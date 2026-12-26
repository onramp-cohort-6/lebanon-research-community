import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  InstitutionListResponse,
  InstitutionRequestResponse,
  OrganizationAdminListResponse,
  OrganizationListResponse,
} from '@repo/contracts';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { PrismaService } from '../src/database/prisma.service';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { ownerPrisma } from './owner-prisma';

// Requesting an institution, its first admin and the admins after that
// (task-55), through the real API
describe('Institution requests and their admins (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const run = Date.now().toString(36);
  const userIds: string[] = [];
  const orphans: string[] = []; // requests whose requester was deleted
  const cookies: Record<string, string> = {};
  const people: Record<string, string> = {};
  let requested: InstitutionRequestResponse;

  const name = (label: string) => `Requested ${label} ${run}`;

  const as = (who: string) => {
    const server = app.getHttpServer();
    const cookie = cookies[who] as string;
    return {
      get: (path: string) => request(server).get(path).set('Cookie', cookie),
      post: (path: string, body: object) =>
        request(server).post(path).set('Cookie', cookie).send(body),
      put: (path: string, body: object) =>
        request(server).put(path).set('Cookie', cookie).send(body),
      patch: (path: string) =>
        request(server).patch(path).set('Cookie', cookie),
    };
  };
  const ask = (who: string, institution: string) =>
    as(who).post('/institutions/requests', {
      name: institution,
      shortName: 'REQ',
      kind: 'UNIVERSITY',
    });
  const admins = () => `/organizations/${requested.id}/admins`;
  const put = (who: string, userIds: string[], previousUserIds: string[]) =>
    as(who).put(admins(), {
      userIds: userIds.map((u) => people[u]),
      previousUserIds: previousUserIds.map((u) => people[u]),
    });
  const audit = async (organizationId: string) =>
    (
      await ownerPrisma().auditLog.findMany({
        where: { detail: { path: ['organizationId'], equals: organizationId } },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      })
    ).map(({ action, actorId, detail }) => ({ action, actorId, detail }));

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);

    for (const label of [
      'requester',
      'second',
      'third',
      'unitadmin',
      'stranger',
      'platform',
      'newcomer',
    ]) {
      const user = await prisma.user.create({
        data: {
          email: `${label}-${run}@institution-test.example`,
          name: label,
          isPlatformAdmin: label === 'platform',
          onboardedAt: label === 'newcomer' ? null : new Date(),
        },
      });
      userIds.push(user.id);
      people[label] = user.id;
      const session = await app.get(SessionService).createSession(user.id);
      cookies[label] = `${SESSION_COOKIE_NAME}=${session}`;
    }
  });

  afterAll(async () => {
    // Guarded: an undefined or empty filter must never reach deleteMany
    if (prisma && userIds.length > 0) {
      const organizations = await prisma.organization.findMany({
        where: {
          OR: [{ requestedById: { in: userIds } }, { id: { in: orphans } }],
        },
        select: { id: true },
      });
      const ids = organizations.map((o) => o.id);
      await ownerPrisma().auditLog.deleteMany({
        where: { actorId: { in: userIds } },
      });
      // Together: an institution that still exists may not lose its last admin
      await prisma.$transaction([
        prisma.organizationAdmin.deleteMany({
          where: { organizationId: { in: ids } },
        }),
        prisma.organizationUnit.deleteMany({
          where: { organizationId: { in: ids } },
        }),
        prisma.organization.deleteMany({ where: { id: { in: ids } } }),
        prisma.user.deleteMany({ where: { id: { in: userIds } } }),
      ]);
    }
    await app?.close();
    await ownerPrisma().$disconnect();
  });

  it('refuses a web address that is not http(s)', () =>
    as('requester')
      .post('/institutions/requests', {
        name: name('Bad'),
        shortName: 'BAD',
        kind: 'UNIVERSITY',
        website: 'javascript:alert(1)',
      })
      .expect(400));

  it('creates a PENDING request: in the console, not in the public list', async () => {
    requested = (await ask('requester', `  ${name('One')}  `).expect(201))
      .body as InstitutionRequestResponse;
    expect(requested).toEqual({
      id: expect.any(String) as string,
      name: name('One'),
      shortName: 'REQ',
      status: 'PENDING',
    });

    const console = (
      await as('platform')
        .get('/organizations?status=PENDING&limit=100')
        .expect(200)
    ).body as OrganizationListResponse;
    expect(
      console.organizations.find((o) => o.id === requested.id)?.requestedBy?.id,
    ).toBe(people.requester);
    const listed = (await as('stranger').get('/institutions').expect(200))
      .body as InstitutionListResponse;
    expect(listed.institutions.map((i) => i.id)).not.toContain(requested.id);
  });

  it('is a 409 for the same name in another letter case', async () => {
    const res = await ask('second', name('One').toUpperCase()).expect(409);
    expect(res.body).toMatchObject({
      message: 'This institution has already been requested.',
    });
  });

  it('is a 409 for the same name with other spaces', () =>
    ask('second', name('One').replace(' ', '  \u00a0')).expect(409));

  it.each([
    ['name', { name: 'Hidden\u0000 Institute' }],
    ['shortName', { shortName: 'A\u0000B' }],
    ['city', { city: 'Bei\u0000rut' }],
    ['website', { website: 'https://a.example/\u0000' }],
  ])('is a 400 for a hidden character in %s', (_field, bad) =>
    as('second')
      .post('/institutions/requests', {
        name: name('Hidden'),
        shortName: 'HID',
        kind: 'UNIVERSITY',
        ...bad,
      })
      .expect(400),
  );

  it('lets one of two identical requests sent at once through', async () => {
    const both = await Promise.all([
      ask('second', name('Twice')),
      ask('third', name('Twice')),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it('allows 3 requests waiting for review', async () => {
    for (const label of ['A', 'B', 'C']) {
      await ask('stranger', name(label)).expect(201);
    }
    const res = await ask('stranger', name('D')).expect(400);
    expect(res.body).toMatchObject({
      message: 'You can have up to 3 requests waiting for review.',
    });
  });

  it('hides the admins of a pending institution (404)', () =>
    as('requester').get(admins()).expect(404));

  it('approving twice at once: one wins, one admin, one audit row', async () => {
    const approve = () =>
      as('platform').patch(`/organizations/${requested.id}/approve`);
    const both = await Promise.all([approve(), approve()]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);

    const rows = await prisma.organizationAdmin.findMany({
      where: { organizationId: requested.id },
    });
    expect(rows).toMatchObject([{ userId: people.requester, unitId: null }]);
    expect(await audit(requested.id)).toEqual([
      {
        action: 'INSTITUTION_APPROVED',
        actorId: people.platform,
        detail: {
          organizationId: requested.id,
          firstAdminId: people.requester,
        },
      },
    ]);
    const res = await ask('third', name('One')).expect(409);
    expect(res.body).toMatchObject({
      message: 'This institution is already listed.',
    });
  });

  it('records a rejection', async () => {
    const other = (await ask('third', name('Rejected')).expect(201))
      .body as InstitutionRequestResponse;
    await as('platform').patch(`/organizations/${other.id}/reject`).expect(200);
    expect(await audit(other.id)).toEqual([
      {
        action: 'INSTITUTION_REJECTED',
        actorId: people.platform,
        detail: { organizationId: other.id },
      },
    ]);
    // A rejected name may be asked again
    await ask('third', name('Rejected')).expect(201);
  });

  it('is 403 for a unit admin, 404 for a stranger and a platform admin', async () => {
    const unit = await prisma.organizationUnit.create({
      data: {
        organizationId: requested.id,
        kind: 'DEPARTMENT',
        name: 'Computer Science',
      },
    });
    await prisma.organizationAdmin.create({
      data: {
        organizationId: requested.id,
        userId: people.unitadmin as string,
        unitId: unit.id,
      },
    });
    for (const [who, status] of [
      ['unitadmin', 403],
      ['stranger', 404],
      ['platform', 404],
    ] as const) {
      await as(who).get(admins()).expect(status);
      await put(who, [who], ['requester']).expect(status);
    }
  });

  it('refuses an empty list and a person who has not onboarded', async () => {
    await put('requester', [], ['requester']).expect(400);
    const res = await put(
      'requester',
      ['requester', 'newcomer'],
      ['requester'],
    ).expect(400);
    expect(res.body).toMatchObject({ message: 'Unknown person.' });
  });

  it('grants and removes admins, with an audit row per change', async () => {
    const granted = (
      await put('requester', ['requester', 'second'], ['requester']).expect(200)
    ).body as OrganizationAdminListResponse;
    expect(granted.admins.map((a) => a.id)).toEqual([
      people.requester,
      people.second,
    ]);

    // Stale: whoever saw only the requester must reload first
    await put('requester', ['requester'], ['requester']).expect(409);

    // The new admin swaps the requester for a third person
    const swapped = (
      await put('second', ['second', 'third'], ['requester', 'second']).expect(
        200,
      )
    ).body as OrganizationAdminListResponse;
    expect(swapped.admins.map((a) => a.id)).toEqual([
      people.second,
      people.third,
    ]);
    await as('requester').get(admins()).expect(404);
    // The unit admin is untouched
    expect(
      await prisma.organizationAdmin.count({
        where: { organizationId: requested.id, userId: people.unitadmin },
      }),
    ).toBe(1);

    const change = (action: string, actor: string, target: string) => ({
      action,
      actorId: people[actor],
      detail: { organizationId: requested.id, userId: people[target] },
    });
    const rows = (await audit(requested.id)).slice(1);
    expect(rows).toHaveLength(3);
    expect(rows).toEqual(
      expect.arrayContaining([
        change('INSTITUTION_ADMIN_GRANTED', 'requester', 'second'),
        change('INSTITUTION_ADMIN_GRANTED', 'second', 'third'),
        change('INSTITUTION_ADMIN_REMOVED', 'second', 'requester'),
      ]),
    );
  });

  it('two admins removing each other at once: one is refused', async () => {
    const both = await Promise.all([
      put('second', ['second'], ['second', 'third']),
      put('third', ['third'], ['second', 'third']),
    ]);
    // The loser is no longer an admin when it gets the lock
    expect(both.map((r) => r.status).sort()).toEqual([200, 404]);
    expect(
      await prisma.organizationAdmin.count({
        where: { organizationId: requested.id, unitId: null },
      }),
    ).toBe(1);
  });

  it('refuses to approve a request whose requester’s account is gone', async () => {
    const orphan = (await ask('newcomer', name('Orphan')).expect(201))
      .body as InstitutionRequestResponse;
    orphans.push(orphan.id);
    await prisma.user.delete({ where: { id: people.newcomer as string } });

    await as('platform')
      .patch(`/organizations/${orphan.id}/approve`)
      .expect(409);
    expect(
      await prisma.organization.findUnique({
        where: { id: orphan.id },
        select: { status: true, approvedById: true },
      }),
    ).toEqual({ status: 'PENDING', approvedById: null });
    expect(await audit(orphan.id)).toEqual([]);
    await as('platform')
      .patch(`/organizations/${orphan.id}/reject`)
      .expect(200);
  });

  describe('deleting accounts, which deletes their admin rows', () => {
    const wholeAdmins = async () =>
      (
        await prisma.organizationAdmin.findMany({
          where: { organizationId: requested.id, unitId: null },
          select: { userId: true },
        })
      ).map((a) => a.userId);

    it('refuses the account of the last admin', async () => {
      const [last] = await wholeAdmins();
      await expect(
        prisma.user.delete({ where: { id: last as string } }),
      ).rejects.toThrow(/needs at least one admin/);
      expect(await wholeAdmins()).toEqual([last]);
    });

    it('lets a unit admin go', async () => {
      await prisma.user.delete({ where: { id: people.unitadmin as string } });
      expect(await wholeAdmins()).toHaveLength(1);
    });

    it('two admins deleted at once: one is refused', async () => {
      await prisma.organizationAdmin.create({
        data: {
          organizationId: requested.id,
          userId: people.stranger as string,
        },
      });
      const both = await wholeAdmins();
      expect(both).toHaveLength(2);

      // Both run the commit-time check while neither has committed: the second
      // must wait for the first instead of still counting the row it deleted
      const remove = (id: string, checked: () => Promise<unknown>) =>
        prisma.$transaction(async (tx) => {
          await tx.user.delete({ where: { id } });
          await tx.$executeRaw`SET CONSTRAINTS ALL IMMEDIATE`;
          await checked();
        });
      let second: Promise<unknown> = Promise.resolve();
      const first = remove(both[0] as string, async () => {
        second = remove(both[1] as string, () => Promise.resolve());
        second.catch(() => {}); // settled below
        await new Promise((resolve) => setTimeout(resolve, 500));
      });
      await first;
      const results = await Promise.allSettled([first, second]);
      expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected']);
      expect(await wholeAdmins()).toEqual([both[1]]);
    });
  });
});
