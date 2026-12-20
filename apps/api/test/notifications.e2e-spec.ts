import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  ClubDetailResponse,
  MemberListResponse,
  NotificationListResponse,
} from '@repo/contracts';
import type { PrismaClient } from '@repo/db';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { ownerPrisma } from './owner-prisma';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { NotificationsProcessor } from '../src/notifications/notifications.processor';

// Notifications (task-52) through the real API, Postgres with row-level
// security, the queue, SMTP and Mailpit.
describe('Notifications (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient;
  const run = `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};
  const addresses: string[] = [];
  const mailpit = process.env.MAILPIT_API_URL;

  const person = async (label: string, emails = false) => {
    const email = `${label}-${run}@notif-test.example`;
    const u = await prisma.user.create({
      data: {
        email,
        name: label,
        onboardedAt: new Date(),
        profile: { create: { headline: `${label} headline`, city: 'Beirut' } },
      },
    });
    ids[label] = u.id;
    addresses.push(email);
    if (emails) {
      await prisma.emailPreference.create({
        data: { userId: u.id, notifications: true },
      });
    }
    const session = await app.get(SessionService).createSession(u.id);
    cookies[label] = `${SESSION_COOKIE_NAME}=${session}`;
  };
  const as = (who: string) => {
    const server = app.getHttpServer();
    const c = cookies[who] as string;
    return {
      get: (path: string) => request(server).get(path).set('Cookie', c),
      post: (path: string) => request(server).post(path).set('Cookie', c),
      patch: (path: string) => request(server).patch(path).set('Cookie', c),
      put: (path: string) => request(server).put(path).set('Cookie', c),
    };
  };
  const bell = async (who: string) =>
    (await as(who).get('/me/notifications').expect(200))
      .body as NotificationListResponse;
  const kinds = async (who: string) =>
    (await bell(who)).notifications.map((n) => n.kind);
  const rowOf = (key: string) =>
    prisma.notification.findUniqueOrThrow({ where: { idempotencyKey: key } });
  const emailStatus = async (id: string) =>
    (await prisma.notification.findUniqueOrThrow({ where: { id } }))
      .emailStatus;
  const until = async <T>(read: () => Promise<T>, done: (v: T) => boolean) => {
    const deadline = Date.now() + 15_000;
    let value = await read();
    while (!done(value) && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      value = await read();
    }
    return value;
  };
  const inbox = async (address: string) => {
    const found = await until(
      async () =>
        (await (
          await fetch(
            `${mailpit}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`,
          )
        ).json()) as { messages: { ID: string; Subject: string }[] },
      (r) => r.messages.length > 0,
    );
    return found.messages;
  };

  let club: ClubDetailResponse;

  // Creates many people and clubs: more than the default 5 s on a busy runner
  beforeAll(async () => {
    if (!mailpit) {
      throw new Error(
        'MAILPIT_API_URL is not set: the email tests read Mailpit (see apps/api/.env.example)',
      );
    }
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = ownerPrisma();
    for (const label of ['admin1', 'admin2', 'asker', 'refused', 'outsider']) {
      await person(label);
    }
    for (const label of ['mailer', 'sweepee']) await person(label, true);
    // Has agreed to nothing: its emails are skipped
    for (const label of ['quiet', 'caller']) await person(label);

    club = (
      await as('admin1')
        .post('/clubs')
        .send({ name: `Notify ${run}`, joinPolicy: 'APPROVAL_REQUIRED' })
        .expect(201)
    ).body as ClubDetailResponse;
    await prisma.membership.create({
      data: { workspaceId: club.id, userId: ids.admin2!, role: 'ADMIN' },
    });
  }, 60_000);

  afterAll(async () => {
    const users = Object.values(ids);
    await prisma.workspace.deleteMany({ where: { founderId: { in: users } } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    for (const address of addresses) {
      await fetch(
        `${mailpit}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`,
        { method: 'DELETE' },
      );
    }
    await app.close();
  });

  const requestIdOf = async (who: string) =>
    (
      (await as('admin1').get(`/workspaces/${club.id}/members`).expect(200))
        .body as MemberListResponse
    ).joinRequests.find((r) => r.user.id === ids[who])?.id as string;

  it('tells every admin of a closed club about a join request', async () => {
    await as('asker').post(`/clubs/${club.slug}/join`).send({}).expect(200);

    for (const admin of ['admin1', 'admin2']) {
      const list = await bell(admin);
      expect(list.unreadCount).toBe(1);
      expect(list.notifications[0]).toMatchObject({
        kind: 'JOIN_REQUEST',
        text: `asker asked to join Notify ${run}`,
        read: false,
      });
    }
  });

  it('tells the person of an approval, and of a refusal even though they are not a member', async () => {
    await as('refused').post(`/clubs/${club.slug}/join`).send({}).expect(200);
    await as('admin1')
      .patch(
        `/workspaces/${club.id}/join-requests/${await requestIdOf('asker')}`,
      )
      .send({ decision: 'APPROVE' })
      .expect(200);
    await as('admin1')
      .patch(
        `/workspaces/${club.id}/join-requests/${await requestIdOf('refused')}`,
      )
      .send({ decision: 'REJECT' })
      .expect(200);

    expect((await bell('asker')).notifications[0]).toMatchObject({
      kind: 'JOIN_APPROVED',
      text: `Your request to join Notify ${run} was approved`,
      href: `/clubs/${club.slug}`,
    });
    expect((await bell('refused')).notifications[0]).toMatchObject({
      kind: 'JOIN_REFUSED',
      text: `Your request to join Notify ${run} was not accepted`,
    });
  });

  it('tells a member of a new role, but not an admin who changed their own', async () => {
    await as('admin1')
      .patch(`/workspaces/${club.id}/members/${ids.asker}`)
      .send({ role: 'MODERATOR' })
      .expect(200);
    await as('admin1')
      .patch(`/workspaces/${club.id}/members/${ids.admin1}`)
      .send({ role: 'ADMIN' })
      .expect(200);

    expect((await bell('asker')).notifications[0]).toMatchObject({
      kind: 'ROLE_CHANGED',
      text: `You are now a moderator of Notify ${run}`,
    });
    expect(await kinds('admin1')).not.toContain('ROLE_CHANGED');
  });

  it('hides a club notification from someone who is no longer in the club (criterion 3)', async () => {
    expect(await kinds('asker')).toEqual(
      expect.arrayContaining(['JOIN_APPROVED', 'ROLE_CHANGED']),
    );

    await prisma.membership.deleteMany({
      where: { workspaceId: club.id, userId: ids.asker },
    });

    const after = await bell('asker');
    expect(after.notifications).toEqual([]);
    expect(after.unreadCount).toBe(0);
    // The row is still there for the owner, and for the club's admins
    expect(
      await prisma.notification.count({ where: { userId: ids.asker } }),
    ).toBeGreaterThan(0);
  });

  it('never notifies twice for the same key (criterion 4)', async () => {
    const notify = () =>
      prisma.$queryRaw<{ id: string | null }[]>`
        SELECT app.notify(
          ${ids.outsider}::uuid, NULL::uuid, 'ACHIEVEMENT_VERIFIED'::text,
          'AUB verified "A paper"'::text, '/achievements'::text,
          ${`dup-${run}`}::text, false) AS id`;

    const [first] = await notify();
    const [second] = await notify();

    expect(first?.id).toEqual(expect.any(String));
    expect(second?.id).toBeNull();
    expect(
      await prisma.notification.count({
        where: { idempotencyKey: `dup-${run}` },
      }),
    ).toBe(1);
    expect((await rowOf(`dup-${run}`)).emailStatus).toBe('NONE');
  });

  it('marks as read for the caller only, and shows nobody else a thing', async () => {
    // outsider has one notification (above); admin2 has two unread requests (asker, refused)
    await as('outsider').put('/me/notifications/read').expect(204);

    expect((await bell('outsider')).unreadCount).toBe(0);
    expect((await bell('admin2')).unreadCount).toBe(2);
    expect(
      await prisma.notification.count({
        where: { userId: ids.admin2, read: true },
      }),
    ).toBe(0);
    expect((await bell('quiet')).notifications.map((n) => n.id)).not.toContain(
      (await bell('outsider')).notifications[0]?.id,
    );

    await as('admin2').put('/me/notifications/read').expect(204);
    expect((await bell('admin2')).unreadCount).toBe(0);
    await request(app.getHttpServer()).get('/me/notifications').expect(401);
  });

  it('tells a person of a connection request', async () => {
    await as('caller')
      .post(`/researchers/${ids.mailer}/connection`)
      .send({})
      .expect(200);

    expect((await bell('mailer')).notifications[0]).toMatchObject({
      kind: 'CONNECTION_REQUEST',
      text: 'caller asked to connect with you',
      href: '/connections',
    });
  });

  describe('the email', () => {
    it('reaches a person who agreed, with the unsubscribe header', async () => {
      const messages = await inbox(`mailer-${run}@notif-test.example`);

      expect(messages).toHaveLength(1);
      expect(messages[0]?.Subject).toBe('caller asked to connect with you');
      const headers = (await (
        await fetch(`${mailpit}/api/v1/message/${messages[0]?.ID}/headers`)
      ).json()) as Record<string, string[]>;
      expect(headers['List-Unsubscribe']?.[0]).toContain('/email/unsubscribe?');
    }, 25_000);

    it('is skipped for a person who agreed to nothing', async () => {
      await as('caller')
        .post(`/researchers/${ids.quiet}/connection`)
        .send({})
        .expect(200);
      const id = (await bell('quiet')).notifications[0]?.id as string;

      expect(
        await until(
          () => emailStatus(id),
          (s) => s !== 'PENDING',
        ),
      ).toBe('SKIPPED');
      const res = await fetch(
        `${mailpit}/api/v1/search?query=${encodeURIComponent(`to:quiet-${run}@notif-test.example`)}`,
      );
      expect(((await res.json()) as { messages: unknown[] }).messages).toEqual(
        [],
      );
    }, 25_000);

    it('is sent by the sweeper when the queue missed it', async () => {
      // A PENDING row written with no job, as if Redis had been down
      const [row] = await prisma.$queryRaw<{ id: string }[]>`
        SELECT app.notify(
          ${ids.sweepee}::uuid, NULL::uuid, 'ACHIEVEMENT_VERIFIED'::text,
          'AUB verified "Swept"'::text, '/achievements'::text,
          ${`sweep-${run}`}::text, true) AS id`;
      const id = row?.id as string;
      await prisma.$executeRaw`
        UPDATE notification SET created_at = now() - interval '5 minutes'
        WHERE id = ${id}::uuid`;
      expect(await emailStatus(id)).toBe('PENDING');

      await app.get(NotificationsProcessor).sweep();

      const messages = await inbox(`sweepee-${run}@notif-test.example`);
      expect(messages[0]?.Subject).toBe('AUB verified "Swept"');
      expect(
        await until(
          () => emailStatus(id),
          (s) => s === 'SENT',
        ),
      ).toBe('SENT');
    }, 25_000);
  });
});
