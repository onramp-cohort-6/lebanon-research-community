import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  ConnectionListResponse,
  ConnectionRequestListResponse,
  ConnectionStateResponse,
  ResearcherProfileResponse,
} from '@repo/contracts';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { PrismaService } from '../src/database/prisma.service';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { sortedPair } from '../src/connections/connection-rules';

const NO_REQUEST = '00000000-0000-7000-8000-000000000000';

// Connections between researchers (task-11), through the real API and
// Postgres. Each run makes its own people and deletes them at the end.
describe('Connections (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const run = Date.now().toString(36);
  const ids: Record<string, string> = {};
  const orgIds: string[] = [];
  const cookies: Record<string, string> = {};

  const person = async (label: string, onboarded = true) => {
    const u = await prisma.user.create({
      data: {
        email: `${label}-${run}@connection-test.example`,
        name: label,
        onboardedAt: onboarded ? new Date() : null,
        profile: { create: { headline: `${label} headline`, city: 'Beirut' } },
      },
    });
    ids[label] = u.id;
    const session = await app.get(SessionService).createSession(u.id);
    cookies[label] = `${SESSION_COOKIE_NAME}=${session}`;
  };
  const as = (who: string) => {
    const server = app.getHttpServer();
    const c = cookies[who] as string;
    return {
      get: (path: string) => request(server).get(path).set('Cookie', c),
      post: (path: string) => request(server).post(path).set('Cookie', c),
      delete: (path: string) => request(server).delete(path).set('Cookie', c),
    };
  };
  const conn = (other: string) => `/researchers/${ids[other]}/connection`;
  const disconnect = (other: string) => `${conn(other)}?target=CONNECTION`;
  const status = async (who: string, other: string) =>
    (
      (await as(who).get(`/researchers/${ids[other]}`).expect(200))
        .body as ResearcherProfileResponse
    ).connectionStatus;
  const requests = async (who: string, direction = 'RECEIVED') =>
    (
      await as(who)
        .get(`/me/connection-requests?direction=${direction}`)
        .expect(200)
    ).body as ConnectionRequestListResponse;
  // Accept or decline the request the profile shows, as the web app does
  const answer = async (who: string, other: string, verb: string) => {
    const p = (await as(who).get(`/researchers/${ids[other]}`).expect(200))
      .body as ResearcherProfileResponse;
    return as(who)
      .post(`${conn(other)}/${verb}`)
      .send({ requestId: p.connectionRequestId ?? NO_REQUEST });
  };
  const names = (list: { items: { researcher: { name: string } }[] }) =>
    list.items.map((i) => i.researcher.name);
  const pairRow = (a: string, b: string) => {
    const [userLowId, userHighId] = sortedPair(ids[a]!, ids[b]!);
    return prisma.connection.findUnique({
      where: { userLowId_userHighId: { userLowId, userHighId } },
    });
  };

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    for (const label of ['amal', 'bilal', 'carla', 'dina', 'elias', 'fadi']) {
      await person(label);
    }
    await person('ghost', false); // never finished /welcome
  });

  afterAll(async () => {
    const all = Object.values(ids);
    await prisma.achievement.deleteMany({ where: { userId: { in: all } } });
    await prisma.user.deleteMany({ where: { id: { in: all } } }); // connections cascade
    await prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
    await app.close();
  });

  it('requires a session', async () => {
    const server = app.getHttpServer();
    await request(server).post(conn('bilal')).expect(401);
    await request(server).get('/me/connection-requests').expect(401);
  });

  it('refuses yourself (400), an unknown or unfinished account (404) and a bad id (400)', async () => {
    await as('amal').post(conn('amal')).expect(400);
    await as('amal')
      .post('/researchers/00000000-0000-7000-8000-000000000000/connection')
      .expect(404);
    await as('amal').post(conn('ghost')).expect(404);
    // An unfinished account cannot send one either: nobody could answer it
    await as('ghost').post(conn('amal')).expect(403);
    await as('amal').post('/researchers/not-an-id/connection').expect(400);
  });

  it('sends a request: each side sees its half, and a second one is refused', async () => {
    const res = (await as('amal').post(conn('bilal')).expect(200))
      .body as ConnectionStateResponse;
    expect(res).toEqual({
      connectionStatus: 'PENDING_SENT',
      connectionCount: 0,
    });
    expect(await status('bilal', 'amal')).toBe('PENDING_RECEIVED');
    await as('amal').post(conn('bilal')).expect(409);
    expect(names(await requests('bilal'))).toEqual(['amal']);
    expect(names(await requests('amal', 'SENT'))).toEqual(['bilal']);
  });

  it('the other person cannot send a separate request back: connecting accepts', async () => {
    const res = (await as('bilal').post(conn('amal')).expect(200))
      .body as ConnectionStateResponse;
    expect(res).toEqual({ connectionStatus: 'CONNECTED', connectionCount: 1 });
    expect(await status('amal', 'bilal')).toBe('CONNECTED');
    await as('amal').post(conn('bilal')).expect(409);
  });

  it('keeps one row when two people ask each other at the same moment', async () => {
    const [x, y] = await Promise.all([
      as('carla').post(conn('dina')),
      as('dina').post(conn('carla')),
    ]);
    expect([x.status, y.status]).toEqual([200, 200]);
    expect(await status('carla', 'dina')).toBe('CONNECTED');
    expect(
      await prisma.connection.count({
        where: { requesterId: { in: [ids.carla!, ids.dina!] } },
      }),
    ).toBe(1);
  });

  it('withdraws a waiting request, which removes it', async () => {
    await as('elias').post(conn('fadi')).expect(200);
    const res = (await as('elias').delete(conn('fadi')).expect(200))
      .body as ConnectionStateResponse;
    expect(res.connectionStatus).toBe('NONE');
    expect(await pairRow('elias', 'fadi')).toBeNull();
    await as('elias').delete(conn('fadi')).expect(404);
    expect((await answer('fadi', 'elias', 'accept')).status).toBe(404);
  });

  it('either person ends a connection: counts and mutuals drop at once, and they can ask again', async () => {
    // Fresh people, so the counts are this test's own (task-66)
    for (const label of ['hana', 'imad', 'jana', 'kamal']) await person(label);
    const link = async (a: string, b: string) => {
      await as(a).post(conn(b)).expect(200);
      await as(b).post(conn(a)).expect(200); // asking back accepts
    };
    await link('hana', 'imad');
    await link('hana', 'jana');
    await link('imad', 'jana');
    const count = async (who: string) =>
      (
        (await as('kamal').get(`/researchers/${ids[who]}`).expect(200))
          .body as ResearcherProfileResponse
      ).connectionCount;
    // Jana and Imad have Hana in common, until Hana and Imad part
    const mutualWithImad = async () => {
      const list = (
        await as('jana').get(`/researchers/${ids.jana}/connections`).expect(200)
      ).body as ConnectionListResponse;
      return list.items.find((i) => i.researcher.name === 'imad')
        ?.mutualConnectionCount;
    };
    expect(await count('hana')).toBe(2);
    expect(await count('imad')).toBe(2);
    expect(await mutualWithImad()).toBe(1);

    // A Withdraw from a stale screen never ends a connection
    await as('hana').delete(conn('imad')).expect(404);
    expect(await status('hana', 'imad')).toBe('CONNECTED');

    // hana asked imad first; imad, who accepted, ends it
    const res = (await as('imad').delete(disconnect('hana')).expect(200))
      .body as ConnectionStateResponse;
    expect(res).toEqual({ connectionStatus: 'NONE', connectionCount: 1 });
    expect(await pairRow('hana', 'imad')).toBeNull();
    expect(await status('hana', 'imad')).toBe('NONE');
    expect(await status('imad', 'hana')).toBe('NONE');
    expect(await count('hana')).toBe(1);
    expect(await count('imad')).toBe(1);
    expect(await mutualWithImad()).toBe(0);

    // Nothing left to remove, and a stranger has nothing to remove either
    await as('imad').delete(disconnect('hana')).expect(404);
    await as('kamal').delete(disconnect('hana')).expect(404);

    // The one who asked first can end it too
    await as('hana').delete(disconnect('jana')).expect(200);
    expect(await count('hana')).toBe(0);

    // Either can ask again at once
    await as('hana').post(conn('imad')).expect(200);
    expect(await status('hana', 'imad')).toBe('PENDING_SENT');
    expect(await status('imad', 'hana')).toBe('PENDING_RECEIVED');

    // A Remove from a stale screen never withdraws that new request
    await as('hana').delete(disconnect('imad')).expect(404);
    expect(await status('hana', 'imad')).toBe('PENDING_SENT');
    await as('hana')
      .delete(`${conn('imad')}?target=BOTH`)
      .expect(400);
  });

  it('answers only the request that was shown, not a newer one', async () => {
    await as('elias').post(conn('fadi')).expect(200);
    const shown = (
      (await as('fadi').get(`/researchers/${ids.elias}`).expect(200))
        .body as ResearcherProfileResponse
    ).connectionRequestId;
    expect(shown).toEqual(expect.any(String));
    // elias withdraws and asks again while fadi is looking at the old one
    await as('elias').delete(conn('fadi')).expect(200);
    await as('elias').post(conn('fadi')).expect(200);
    await as('fadi')
      .post(`${conn('elias')}/accept`)
      .send({ requestId: shown })
      .expect(409);
    expect(await status('fadi', 'elias')).toBe('PENDING_RECEIVED');
    await as('fadi')
      .post(`${conn('elias')}/accept`)
      .send({})
      .expect(400);
    await as('elias').delete(conn('fadi')).expect(200);
  });

  it('gives every new request a new id, so an old answer cannot reach it', async () => {
    await as('dina').post(conn('elias')).expect(200);
    const first = (
      (await as('elias').get(`/researchers/${ids.dina}`).expect(200))
        .body as ResearcherProfileResponse
    ).connectionRequestId;
    expect((await answer('elias', 'dina', 'decline')).status).toBe(200);
    await as('elias').post(conn('dina')).expect(200); // the decliner asks
    expect((await answer('dina', 'elias', 'decline')).status).toBe(200);
    await as('dina').post(conn('elias')).expect(200); // and so does dina
    await as('elias')
      .post(`${conn('dina')}/accept`)
      .send({ requestId: first })
      .expect(409);
    expect((await answer('elias', 'dina', 'accept')).status).toBe(200);
  });

  describe('a decline', () => {
    beforeAll(async () => {
      await as('elias').post(conn('amal')).expect(200);
      expect((await answer('amal', 'elias', 'decline')).status).toBe(200);
    });

    it('is never shown to the sender, and the request leaves the inbox', async () => {
      expect(await status('elias', 'amal')).toBe('PENDING_SENT');
      expect(await status('amal', 'elias')).toBe('NONE');
      expect(names(await requests('elias', 'SENT'))).toContain('amal');
      expect(names(await requests('amal'))).not.toContain('elias');
    });

    it('makes the sender wait 30 days: asking again changes nothing for the other person', async () => {
      await as('elias').post(conn('amal')).expect(409); // still looks sent
      await as('elias').delete(conn('amal')).expect(200);
      expect(await status('elias', 'amal')).toBe('NONE');
      // Withdrawing kept the row, so the wait did not restart
      const held = await pairRow('elias', 'amal');
      expect(held?.status).toBe('DECLINED');
      const again = (await as('elias').post(conn('amal')).expect(200))
        .body as ConnectionStateResponse;
      expect(again.connectionStatus).toBe('PENDING_SENT');
      expect(names(await requests('amal'))).not.toContain('elias');
      // A new sent time, as a real new request would have: the Sent tab
      // must not give the decline away
      // and a new id, as a withdrawn and re-sent pending request gets, so
      // no list cursor can tell the two apart either
      const after = await pairRow('elias', 'amal');
      expect(after!.requestedAt.getTime()).toBeGreaterThan(
        held!.requestedAt.getTime(),
      );
      expect(after!.id).not.toBe(held!.id);
      expect(after!.respondedAt).toEqual(held!.respondedAt); // wait unchanged
    });

    it('lets the sender really ask again once the 30 days have passed', async () => {
      const row = await pairRow('elias', 'amal');
      await prisma.connection.update({
        where: { id: row!.id },
        data: { respondedAt: new Date(Date.now() - 31 * 86_400_000) },
      });
      expect(await status('elias', 'amal')).toBe('NONE');
      await as('elias').post(conn('amal')).expect(200);
      expect(await status('amal', 'elias')).toBe('PENDING_RECEIVED');
    });

    it('lets the one who declined ask at any time', async () => {
      await as('fadi').post(conn('carla')).expect(200);
      expect((await answer('carla', 'fadi', 'decline')).status).toBe(200);
      const res = (await as('carla').post(conn('fadi')).expect(200))
        .body as ConnectionStateResponse;
      expect(res.connectionStatus).toBe('PENDING_SENT');
      expect(await status('fadi', 'carla')).toBe('PENDING_RECEIVED');
    });
  });

  it('lists connections with mutual counts, and the request counts for the badge', async () => {
    // amal-bilal and carla-dina are connected; connect amal-carla and bilal-carla
    await as('amal').post(conn('carla')).expect(200);
    expect((await answer('carla', 'amal', 'accept')).status).toBe(200);
    await as('bilal').post(conn('carla')).expect(200);
    await as('carla').post(conn('bilal')).expect(200);

    const list = (
      await as('amal').get(`/researchers/${ids.carla}/connections`).expect(200)
    ).body as ConnectionListResponse;
    expect(names(list).sort()).toEqual(['amal', 'bilal', 'dina']);
    expect(list.total).toBe(3);
    const bilal = list.items.find((i) => i.researcher.name === 'bilal');
    expect(bilal?.mutualConnectionCount).toBe(1); // carla knows amal and bilal

    const inbox = await requests('amal');
    expect(inbox.counts).toEqual({
      received: inbox.total,
      sent: expect.any(Number) as number,
    });
    expect(list.nextCursor).toBeNull();
    await as('amal').get('/me/connection-requests?cursor=bm9wZQ').expect(400);
    await as('amal').get('/me/connection-requests?cursor=a%20b').expect(400);
  });

  it('pages by cursor, so answering a request never makes the next page skip one', async () => {
    await person('pager');
    const senders = Array.from({ length: 21 }, (_, i) => `sender${i}`);
    for (const label of senders) await person(label);
    const base = Date.now() - 86_400_000;
    await prisma.connection.createMany({
      data: senders.map((label, i) => {
        const [userLowId, userHighId] = sortedPair(ids[label]!, ids.pager!);
        return {
          userLowId,
          userHighId,
          requesterId: ids[label]!,
          requestedAt: new Date(base + i * 1000),
        };
      }),
    });
    const first = await requests('pager');
    expect(first.items).toHaveLength(20);
    expect(first.total).toBe(21);
    expect(first.items[0]?.requestId).toEqual(expect.any(String));
    // Accept someone on the first page, then ask for the next one
    const top = first.items[0]!;
    await as('pager')
      .post(`/researchers/${top.researcher.id}/connection/accept`)
      .send({ requestId: top.requestId })
      .expect(200);
    const second = (
      await as('pager')
        .get(`/me/connection-requests?cursor=${first.nextCursor}`)
        .expect(200)
    ).body as ConnectionRequestListResponse;
    expect(names(second)).toEqual(['sender0']); // the oldest, not skipped
    expect(second.nextCursor).toBeNull();
    // The sender never gets the request id
    expect((await requests('sender5', 'SENT')).items[0]?.requestId).toBeNull();
  });

  it('serves a minimal profile: basics, public achievements, connections', async () => {
    const org = await prisma.organization.create({
      data: { name: `Test org ${run}`, shortName: 'TST', kind: 'UNIVERSITY' },
    });
    orgIds.push(org.id);
    const now = new Date();
    await prisma.achievement.createMany({
      data: [
        {
          userId: ids.bilal!,
          type: 'PUBLICATION',
          title: 'Shown paper',
          year: 2024,
        },
        {
          userId: ids.bilal!,
          type: 'GRANT',
          title: 'Hidden grant',
          year: 2023,
          status: 'REJECTED',
          organizationId: org.id,
          submittedAt: now,
          reviewedAt: now,
          rejectionReason: 'Not in our records',
        },
      ],
    });
    const p = (await as('amal').get(`/researchers/${ids.bilal}`).expect(200))
      .body as ResearcherProfileResponse;
    expect(p).toMatchObject({
      name: 'bilal',
      headline: 'bilal headline',
      city: 'Beirut',
      connectionCount: 2,
      connectionStatus: 'CONNECTED',
      clubs: [],
    });
    expect(p.achievements.map((a) => a.title)).toEqual(['Shown paper']);
    expect(await status('bilal', 'bilal')).toBe('SELF');
    await as('amal').get(`/researchers/${ids.ghost}`).expect(404);
  });

  it('the database itself refuses a self pair, a reversed pair and an outside requester', async () => {
    const [low, high] = sortedPair(ids.dina!, ids.fadi!);
    await expect(
      prisma.connection.create({
        data: { userLowId: low, userHighId: low, requesterId: low },
      }),
    ).rejects.toThrow(/connection_pair_order_check/);
    await expect(
      prisma.connection.create({
        data: { userLowId: high, userHighId: low, requesterId: low },
      }),
    ).rejects.toThrow(/connection_pair_order_check/);
    await expect(
      prisma.connection.create({
        data: { userLowId: low, userHighId: high, requesterId: ids.amal! },
      }),
    ).rejects.toThrow(/connection_requester_in_pair_check/);
  });
});
