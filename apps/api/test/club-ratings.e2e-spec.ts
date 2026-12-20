import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type { ClubDetailResponse, ClubListResponse } from '@repo/contracts';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import type { PrismaClient } from '@repo/db';
import { ownerPrisma } from './owner-prisma';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { RankingService } from '../src/ranking/ranking.service';
import { RANKING_WEIGHT, bayesianScore } from '../src/workspaces/rating-rules';

// Rating a club through the real API and Postgres (task-16): who may rate,
// the counters and the score kept in the rating's transaction, concurrent
// ratings, and the nightly recount.
describe('Club ratings (e2e)', () => {
  let app: INestApplication<App>;
  // Fixtures write as the owner: the app under test is bound by row-level
  // security as cedar_app (task-26, test/owner-prisma.ts)
  let prisma: PrismaClient;
  const run = `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};

  const person = async (label: string) => {
    const u = await prisma.user.create({
      data: {
        email: `${label}-${run}@ratings-test.example`,
        name: label,
        onboardedAt: new Date(),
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
      put: (path: string) => request(server).put(path).set('Cookie', c),
    };
  };
  const create = async (who: string, name: string) =>
    (
      await as(who)
        .post('/clubs')
        .send({ name: `${name} ${run}`, joinPolicy: 'OPEN' })
        .expect(201)
    ).body as ClubDetailResponse;
  const join = (workspaceId: string, who: string, role = 'MEMBER') =>
    prisma.membership.create({
      data: {
        workspaceId,
        userId: ids[who]!,
        role: role as 'MEMBER' | 'MODERATOR',
      },
    });
  const rate = (who: string, slug: string, body: object) =>
    as(who).put(`/clubs/${slug}/rating`).send(body);
  const counters = async (workspaceId: string) =>
    prisma.workspace.findUniqueOrThrow({
      where: { id: workspaceId },
      select: {
        ratingCount: true,
        ratingSum: true,
        rankScore: true,
        claritySum: true,
        clarityCount: true,
      },
    });
  // C the way the service reads it: the mean of every club rating
  const platformAverage = async () => {
    const { _sum } = await prisma.workspace.aggregate({
      _sum: { ratingCount: true, ratingSum: true },
    });
    return _sum.ratingCount ? (_sum.ratingSum ?? 0) / _sum.ratingCount : 0;
  };

  // The platform average C every score is computed with, as the API read it:
  // solved back out of the stored score, (sum + m·C) / (count + m)
  const averageUsed = (row: {
    rankScore: number;
    ratingCount: number;
    ratingSum: number;
  }) =>
    (row.rankScore * (row.ratingCount + RANKING_WEIGHT) - row.ratingSum) /
    RANKING_WEIGHT;
  // C is shared by every club, and other suites rate clubs in parallel in CI,
  // so C can move between the API's write and the test's read. A score is
  // right when the C it used lies between C just before the rating (with
  // this rating added) and C just after: with nothing in parallel, both are
  // the same number. The old bug, C read without this rating, fails it.
  const expectAverageBetween = (used: number, a: number, b: number) => {
    expect(used).toBeGreaterThanOrEqual(Math.min(a, b) - 1e-9);
    expect(used).toBeLessThanOrEqual(Math.max(a, b) + 1e-9);
  };
  const totals = async () => {
    const { _sum } = await prisma.workspace.aggregate({
      _sum: { ratingCount: true, ratingSum: true },
    });
    return { count: _sum.ratingCount ?? 0, sum: _sum.ratingSum ?? 0 };
  };

  let main: ClubDetailResponse;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = ownerPrisma();
    for (const label of ['admin', 'member', 'moderator', 'outsider']) {
      await person(label);
    }
    main = await create('admin', 'Rated');
    await join(main.id, 'member');
    await join(main.id, 'moderator', 'MODERATOR');
  });

  afterAll(async () => {
    const users = Object.values(ids);
    await prisma.workspace.deleteMany({ where: { founderId: { in: users } } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.$disconnect();
    await app.close();
  });

  it('records a rating, the counters and the score', async () => {
    const before = await totals();
    const res = await rate('member', main.slug, {
      stars: 4,
      clarity: 5,
    }).expect(200);
    const detail = res.body as ClubDetailResponse;
    expect(detail.myRating).toEqual({
      stars: 4,
      clarity: 5,
      activity: null,
      mentorship: null,
      review: null,
    });
    expect(detail).toMatchObject({ ratingCount: 1, ratingAverage: 4 });
    expect(detail.subScores).toEqual({
      clarity: 5,
      activity: null,
      mentorship: null,
    });
    // C counts this rating: it is read after the counters are updated
    const after = await platformAverage();
    const row = await counters(main.id);
    expectAverageBetween(
      averageUsed(row),
      (before.sum + 4) / (before.count + 1),
      after,
    );
    expect(row.rankScore).toBeCloseTo(
      bayesianScore(1, 4, averageUsed(row)),
      10,
    );
    expect(detail.score).toBeCloseTo(row.rankScore, 10);
  });

  it('edits the rating without a second one, and clears a sub-score', async () => {
    const res = await rate('member', main.slug, {
      stars: 2,
      clarity: null,
      review: '   ',
    }).expect(200);
    const detail = res.body as ClubDetailResponse;
    expect(detail).toMatchObject({ ratingCount: 1, ratingAverage: 2 });
    expect(detail.subScores.clarity).toBeNull();
    expect(detail.myRating).toMatchObject({ stars: 2, review: null });
    expect(await counters(main.id)).toMatchObject({
      ratingCount: 1,
      ratingSum: 2,
      clarityCount: 0,
      claritySum: 0,
    });
  });

  it('lets a moderator rate, and blocks everyone else who should not', async () => {
    await rate('moderator', main.slug, { stars: 5 }).expect(200);

    await rate('outsider', main.slug, { stars: 5 }).expect(403);
    await rate('admin', main.slug, { stars: 5 }).expect(403);

    // The founder stays blocked after losing the ADMIN role
    await prisma.membership.updateMany({
      where: { workspaceId: main.id, userId: ids.admin! },
      data: { role: 'MEMBER' },
    });
    await rate('admin', main.slug, { stars: 5 }).expect(403);
    const detail = (await as('admin').get(`/clubs/${main.slug}`).expect(200))
      .body as ClubDetailResponse;
    expect(detail.rateBlockedReason).toBe('IS_FOUNDER');
    expect(detail.myRating).toBeNull();

    const outsider = (
      await as('outsider').get(`/clubs/${main.slug}`).expect(200)
    ).body as ClubDetailResponse;
    expect(outsider.rateBlockedReason).toBe('NOT_MEMBER');
  });

  it('refuses a bad body and an unknown club', async () => {
    await rate('member', main.slug, { stars: 0 }).expect(400);
    await rate('member', main.slug, { stars: 6 }).expect(400);
    await rate('member', main.slug, { stars: 3, clarity: 6 }).expect(400);
    await rate('member', main.slug, {
      stars: 3,
      review: 'x'.repeat(1001),
    }).expect(400);
    await rate('member', `nope-${run}`, { stars: 3 }).expect(404);
  });

  it('keeps the counters exact when ten members rate at once', async () => {
    const club = await create('admin', 'Crowd');
    const labels = Array.from({ length: 10 }, (_, i) => `crowd${i}`);
    for (const label of labels) {
      await person(label);
      await join(club.id, label);
    }
    const stars = labels.map((_, i) => (i % 5) + 1);
    const responses = await Promise.all(
      labels.map((label, i) =>
        rate(label, club.slug, { stars: stars[i], activity: stars[i] }),
      ),
    );
    for (const res of responses) expect(res.status).toBe(200);

    const sum = stars.reduce((a, b) => a + b, 0);
    expect(await counters(club.id)).toMatchObject({
      ratingCount: 10,
      ratingSum: sum,
    });
    const stored = await prisma.clubRating.count({
      where: { workspaceId: club.id },
    });
    expect(stored).toBe(10);
  });

  it('treats the same first rating sent twice at once as a rating and an edit', async () => {
    const club = await create('admin', 'Double');
    await join(club.id, 'member');
    const [a, b] = await Promise.all([
      rate('member', club.slug, { stars: 3 }),
      rate('member', club.slug, { stars: 3 }),
    ]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(await counters(club.id)).toMatchObject({
      ratingCount: 1,
      ratingSum: 3,
    });
  });

  it('gives the same score when the same rating is sent again', async () => {
    const club = await create('admin', 'Retried');
    await join(club.id, 'member');
    const before = await totals();
    await rate('member', club.slug, { stars: 5 }).expect(200);
    const first = await counters(club.id);
    // The score counts this rating in C
    expectAverageBetween(
      averageUsed(first),
      (before.sum + 5) / (before.count + 1),
      await platformAverage(),
    );

    // The same rating again changes no total, so the score is computed with
    // the same C, unless another suite rated a club in between
    const around = await totals();
    await rate('member', club.slug, { stars: 5 }).expect(200);
    const again = await counters(club.id);
    const unchanged = await totals();
    if (around.count === unchanged.count && around.sum === unchanged.sum) {
      expect(again.rankScore).toBeCloseTo(first.rankScore, 10);
    } else {
      expectAverageBetween(
        averageUsed(again),
        around.sum / around.count,
        unchanged.sum / unchanged.count,
      );
    }
  });

  it('recounts every club from the ratings overnight', async () => {
    const rated = await create('admin', 'Drifted');
    const empty = await create('admin', 'Unrated');
    await join(rated.id, 'member');
    await join(rated.id, 'moderator', 'MODERATOR');
    await rate('member', rated.slug, { stars: 4, mentorship: 3 }).expect(200);
    await rate('moderator', rated.slug, { stars: 5 }).expect(200);

    await prisma.workspace.update({
      where: { id: rated.id },
      data: { ratingCount: 99, ratingSum: 400, rankScore: 1 },
    });
    await prisma.workspace.update({
      where: { id: empty.id },
      data: { rankScore: 0 },
    });

    const { clubs, platformAverage: c } = await app
      .get(RankingService)
      .recompute();
    expect(clubs).toBeGreaterThanOrEqual(2);

    const row = await prisma.workspace.findUniqueOrThrow({
      where: { id: rated.id },
      select: {
        ratingCount: true,
        ratingSum: true,
        rankScore: true,
        mentorshipCount: true,
        mentorshipSum: true,
      },
    });
    expect(row).toMatchObject({
      ratingCount: 2,
      ratingSum: 9,
      mentorshipCount: 1,
      mentorshipSum: 3,
    });
    expect(row.rankScore).toBeCloseTo(bayesianScore(2, 9, c), 6);

    const none = await counters(empty.id);
    expect(none.ratingCount).toBe(0);
    expect(none.rankScore).toBeCloseTo(c, 6);
  });

  it('lists the club with the higher score first', async () => {
    const high = await create('admin', 'Higher');
    const low = await create('admin', 'Lower');
    await prisma.workspace.update({
      where: { id: high.id },
      data: { rankScore: 4.9 },
    });
    await prisma.workspace.update({
      where: { id: low.id },
      data: { rankScore: 1.2 },
    });
    const list = (
      await as('member').get(`/clubs?sort=score&q=${run}`).expect(200)
    ).body as ClubListResponse;
    const order = list.clubs.map((c) => c.id);
    expect(order.indexOf(high.id)).toBeGreaterThanOrEqual(0);
    expect(order.indexOf(high.id)).toBeLessThan(order.indexOf(low.id));
  });
});
