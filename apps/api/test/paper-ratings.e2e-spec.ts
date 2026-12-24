import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type { PaperRatingResponse } from '@repo/contracts';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import type { PrismaClient } from '@repo/db';
import { ownerPrisma } from './owner-prisma';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { PrismaService } from '../src/database/prisma.service';
import type { WorkspaceTx } from '../src/database/workspace-scope';

// Rating a paper of a club's library through the real API and Postgres
// (task-34): one rating per member per paper, the club's average, and who may
// change what.
describe('Paper ratings (e2e)', () => {
  let app: INestApplication<App>;
  // Fixtures write as the owner: the app under test is bound by row-level
  // security as cedar_app (task-26, test/owner-prisma.ts)
  let prisma: PrismaClient;
  const run = randomUUID().slice(0, 8);
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};

  const person = async (label: string) => {
    const u = await prisma.user.create({
      data: {
        email: `${label}-${run}@paper-ratings-test.example`,
        name: label,
        onboardedAt: new Date(),
      },
    });
    ids[label] = u.id;
    const session = await app.get(SessionService).createSession(u.id);
    cookies[label] = `${SESSION_COOKIE_NAME}=${session}`;
  };
  const club = async (label: string, members: string[]) => {
    const w = await prisma.workspace.create({
      data: {
        slug: `rate-${run}-${label.toLowerCase()}`,
        name: `Club ${label}`,
        kind: 'CLUB',
        joinPolicy: 'APPROVAL_REQUIRED',
      },
    });
    ids[label] = w.id;
    await prisma.membership.createMany({
      data: members.map((who) => ({
        workspaceId: w.id,
        userId: ids[who]!,
        role: 'MEMBER' as const,
      })),
    });
  };
  const paperIn = async (club: string) => {
    const paper = await prisma.paper.create({
      data: { doi: `10.5555/rate-${run}-${randomUUID()}`, title: 'Rated' },
    });
    return (
      await prisma.workspacePaper.create({
        data: { workspaceId: ids[club]!, paperId: paper.id },
      })
    ).id;
  };
  const as = (who: string) => {
    const server = app.getHttpServer();
    const c = cookies[who] as string;
    return {
      get: (path: string) => request(server).get(path).set('Cookie', c),
      put: (path: string) => request(server).put(path).set('Cookie', c),
      delete: (path: string) => request(server).delete(path).set('Cookie', c),
    };
  };
  const url = (paper: string, club = 'A') =>
    `/workspaces/${ids[club]}/papers/${paper}/rating`;
  const rating = async (who: string, paper: string) =>
    (await as(who).get(url(paper)).expect(200)).body as PaperRatingResponse;
  const rate = async (who: string, paper: string, stars: number) =>
    (await as(who).put(url(paper)).send({ stars }).expect(200))
      .body as PaperRatingResponse;
  const stored = (paper: string) =>
    prisma.paperRating.findMany({
      where: { workspacePaperId: paper },
      select: { userId: true, stars: true },
      orderBy: { stars: 'asc' },
    });

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = ownerPrisma();

    // mira and mona are in A, bilal is in B
    for (const label of ['mira', 'mona', 'bilal']) await person(label);
    await club('A', ['mira', 'mona']);
    await club('B', ['bilal']);
  });

  afterAll(async () => {
    await prisma.workspace.deleteMany({
      where: { slug: { startsWith: `rate-${run}-` } },
    });
    await prisma.paper.deleteMany({
      where: { doi: { startsWith: `10.5555/rate-${run}-` } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: Object.values(ids) } },
    });
    await prisma.$disconnect();
    await app.close();
  });

  it('keeps one rating per member per paper, and a second PUT changes it', async () => {
    const paper = await paperIn('A');
    expect(await rating('mira', paper)).toEqual({
      average: null,
      count: 0,
      mine: null,
    });
    expect(await rate('mira', paper, 5)).toEqual({
      average: 5,
      count: 1,
      mine: 5,
    });
    expect(await rate('mira', paper, 2)).toEqual({
      average: 2,
      count: 1,
      mine: 2,
    });
    expect(await stored(paper)).toEqual([{ userId: ids.mira, stars: 2 }]);
  });

  it('stores one rating when the first one is sent many times at once', async () => {
    const paper = await paperIn('A');
    await Promise.all(Array.from({ length: 8 }, () => rate('mira', paper, 3)));
    expect(await stored(paper)).toEqual([{ userId: ids.mira, stars: 3 }]);
  });

  it("counts another member's rating, and removes only the caller's", async () => {
    const paper = await paperIn('A');
    await rate('mira', paper, 5);
    expect(await rate('mona', paper, 4)).toEqual({
      average: 4.5,
      count: 2,
      mine: 4,
    });
    expect(await rating('mira', paper)).toEqual({
      average: 4.5,
      count: 2,
      mine: 5,
    });

    await as('mira').delete(url(paper)).expect(204);
    await as('mira').delete(url(paper)).expect(204);
    expect(await rating('mira', paper)).toEqual({
      average: 4,
      count: 1,
      mine: null,
    });
    expect(await stored(paper)).toEqual([{ userId: ids.mona, stars: 4 }]);
  });

  it('refuses stars outside 1 to 5 and a bad paper id', async () => {
    const paper = await paperIn('A');
    for (const body of [{ stars: 0 }, { stars: 6 }, { stars: 2.5 }, {}]) {
      await as('mira').put(url(paper)).send(body).expect(400);
    }
    await as('mira').get(url('not-a-uuid')).expect(400);
    expect(await stored(paper)).toEqual([]);
  });

  it('gives 404 to a non-member, and for a paper of another club', async () => {
    const paper = await paperIn('A');
    const other = await paperIn('B');
    await as('bilal').get(url(paper)).expect(404);
    await as('bilal').put(url(paper)).send({ stars: 1 }).expect(404);
    await as('bilal').delete(url(paper)).expect(404);

    for (const missing of [other, randomUUID()]) {
      await as('mira').get(url(missing)).expect(404);
      await as('mira').put(url(missing)).send({ stars: 1 }).expect(404);
      await as('mira').delete(url(missing)).expect(404);
    }
    expect(await stored(paper)).toEqual([]);
    expect(await stored(other)).toEqual([]);
  });

  it("does not let a member write another member's rating, even past the service (RLS)", async () => {
    const paper = await paperIn('A');
    await rate('mona', paper, 4);
    const asMira = <T>(work: (tx: WorkspaceTx) => Promise<T>) =>
      app.get(PrismaService).forWorkspace(ids.A!, ids.mira!, work);
    const where = { workspacePaperId: paper, userId: ids.mona! };

    expect(await asMira((tx) => tx.paperRating.count({ where }))).toBe(1);
    expect(
      await asMira((tx) =>
        tx.paperRating.updateMany({ where, data: { stars: 1 } }),
      ),
    ).toEqual({ count: 0 });
    expect(await asMira((tx) => tx.paperRating.deleteMany({ where }))).toEqual({
      count: 0,
    });
    await expect(
      asMira((tx) =>
        tx.paperRating.createMany({
          data: [
            {
              workspaceId: ids.A!,
              workspacePaperId: paper,
              userId: ids.bilal!,
              stars: 1,
            },
          ],
        }),
      ),
    ).rejects.toThrow(/row-level security/i);
    expect(await stored(paper)).toEqual([{ userId: ids.mona, stars: 4 }]);
  });

  it('deletes the ratings with the paper', async () => {
    const paper = await paperIn('A');
    await rate('mira', paper, 4);
    await prisma.workspacePaper.delete({ where: { id: paper } });
    expect(await stored(paper)).toEqual([]);
  });
});
