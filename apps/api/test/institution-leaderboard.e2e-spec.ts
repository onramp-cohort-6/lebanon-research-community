import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import type { InstitutionLeaderboardResponse } from '@repo/contracts';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { SessionService } from '../src/auth/session.service';
import { PrismaService } from '../src/database/prisma.service';
import { InstitutionRankingService } from '../src/ranking/institution-ranking.service';
import { ownerPrisma } from './owner-prisma';

// The institution leaderboard (task-35) on real Postgres. Other suites and the
// seed have verified achievements too, so ranks are checked against each other,
// not as absolute numbers.
describe('Institution leaderboard (e2e)', () => {
  let app: INestApplication<App>;
  let cookie: string;
  let userId: string;
  const run = Date.now().toString(36);
  const orgs: Record<'a' | 'b' | 'c' | 'd', string> = {
    a: '',
    b: '',
    c: '',
    d: '',
  };
  let unitId: string;

  const monthsAgo = (months: number) => {
    const date = new Date();
    date.setUTCMonth(date.getUTCMonth() - months);
    return date;
  };
  const achievement = (
    organizationId: string,
    status: 'VERIFIED' | 'SELF_REPORTED' | 'REJECTED',
    reviewedAt = monthsAgo(1),
    extra: { unitId?: string } = {},
  ) =>
    ownerPrisma().achievement.create({
      data: {
        userId,
        organizationId,
        type: 'PUBLICATION',
        title: `Leaderboard entry ${run}`,
        year: 2026,
        status,
        ...(status !== 'SELF_REPORTED' && {
          submittedAt: reviewedAt,
          reviewedAt,
        }),
        ...(status === 'REJECTED' && { rejectionReason: 'No proof' }),
        ...extra,
      },
    });
  const recompute = () => app.get(InstitutionRankingService).recompute();
  const get = (query = '?limit=50') =>
    request(app.getHttpServer())
      .get(`/institutions/leaderboard${query}`)
      .set('Cookie', cookie);
  /** This run's institutions, in the order the route lists them. */
  const ours = async () => {
    const body = (await get().expect(200))
      .body as InstitutionLeaderboardResponse;
    const ids = Object.values(orgs);
    return body.institutions.filter((i) => ids.includes(i.id));
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();

    const user = await app.get(PrismaService).user.create({
      data: { email: `viewer-${run}@leaderboard-test.example`, name: 'Viewer' },
    });
    userId = user.id;
    cookie = `${SESSION_COOKIE_NAME}=${await app.get(SessionService).createSession(userId)}`;

    for (const key of ['a', 'b', 'c', 'd'] as const) {
      const org = await ownerPrisma().organization.create({
        data: {
          name: `Leaderboard ${key.toUpperCase()} ${run}`,
          shortName: `LB${key}`,
          kind: 'UNIVERSITY',
          status: 'ACTIVE',
        },
      });
      orgs[key] = org.id;
    }
    unitId = (
      await ownerPrisma().organizationUnit.create({
        data: { organizationId: orgs.a, kind: 'DEPARTMENT', name: 'Physics' },
      })
    ).id;

    await achievement(orgs.a, 'VERIFIED');
    await achievement(orgs.a, 'VERIFIED', monthsAgo(11), { unitId });
    await achievement(orgs.b, 'VERIFIED');
    await achievement(orgs.b, 'VERIFIED', monthsAgo(14));
    await achievement(orgs.b, 'SELF_REPORTED');
    await achievement(orgs.b, 'REJECTED');
    await achievement(orgs.c, 'VERIFIED', monthsAgo(13));
    await recompute();
  });

  afterAll(async () => {
    const ids = Object.values(orgs);
    // Guarded: with userId undefined, Prisma drops the filter and the owner
    // client (no row-level security) would delete every achievement and user
    if (userId) {
      await ownerPrisma().achievement.deleteMany({ where: { userId } });
      await ownerPrisma().user.deleteMany({ where: { id: userId } });
    }
    await ownerPrisma().organizationUnit.deleteMany({
      where: { organizationId: { in: ids } },
    });
    await ownerPrisma().organization.deleteMany({
      where: { id: { in: ids } },
    });
    await recompute();
    await app.close();
    await ownerPrisma().$disconnect();
  });

  it('ranks by achievements verified in the last 12 months', async () => {
    const [a, b, ...rest] = await ours();

    expect(rest).toEqual([]); // C has only old ones, D none
    expect(a).toMatchObject({ id: orgs.a, verifiedCount: 2 });
    expect(b).toMatchObject({ id: orgs.b, verifiedCount: 1 });
    expect(a!.rank).toBeLessThan(b!.rank);
  });

  it('returns only the public fields', async () => {
    const body = (await get().expect(200))
      .body as InstitutionLeaderboardResponse;

    expect(Object.keys(body).sort()).toEqual(['computedAt', 'institutions']);
    expect(body.computedAt).not.toBeNull();
    expect(
      Object.keys(body.institutions.find((i) => i.id === orgs.a)!).sort(),
    ).toEqual(['id', 'name', 'rank', 'shortName', 'verifiedCount']);
  });

  it('needs a signed-in user and a limit from 1 to 50', async () => {
    await request(app.getHttpServer())
      .get('/institutions/leaderboard')
      .expect(401);
    await get('?limit=0').expect(400);
    await get('?limit=51').expect(400);
    const body = (await get('?limit=1').expect(200))
      .body as InstitutionLeaderboardResponse;
    expect(body.institutions).toHaveLength(1);
  });

  it('gives ties one rank, and updates on the next count', async () => {
    await achievement(orgs.d, 'VERIFIED');
    await achievement(orgs.d, 'VERIFIED');

    await recompute();
    const [a, d, b] = await ours();

    expect([a!.id, d!.id, b!.id]).toEqual([orgs.a, orgs.d, orgs.b]);
    expect(d!.rank).toBe(a!.rank);
    expect(b!.rank).toBeGreaterThanOrEqual(a!.rank + 2); // RANK leaves a gap
  });

  it('hides a suspended institution', async () => {
    await ownerPrisma().organization.update({
      where: { id: orgs.a },
      data: { status: 'SUSPENDED' },
    });

    expect((await ours()).map((i) => i.id)).not.toContain(orgs.a);
  });
});
