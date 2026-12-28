import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type { ApiErrorResponse, LibrarySearchResponse } from '@repo/contracts';
import type { PrismaClient } from '@repo/db';
import { fakeVector } from '../src/ai/fake.provider';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { ownerPrisma } from './owner-prisma';

// What a library search finds by meaning, through the real API and pgvector
// (task-21), and after the papers found by words (task-105). The AI is the fake provider, which gives a text the same vector
// every time and unrelated texts unrelated ones, so each fixture
// passage is given the vector its closeness to the question calls for.
describe('Library search (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient; // the owner: fixtures and checks
  const run = randomUUID().slice(0, 8);
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};
  const QUESTION = `how fast do cedar trees grow ${run}`;

  const search = (who: string, club: string, query: string = QUESTION) =>
    request(app.getHttpServer())
      .post(`/workspaces/${ids[club]}/papers/search`)
      .set('Cookie', cookies[who] ?? '')
      .send({ query });
  const found = async (who: string, club: string, query?: string) =>
    ((await search(who, club, query).expect(200)).body as LibrarySearchResponse)
      .results;

  /** A unit vector whose cosine similarity to the question is `similarity`. */
  const near = (similarity: number) => {
    const q = fakeVector(QUESTION);
    const other = fakeVector(randomUUID());
    const along = other.reduce((sum, v, i) => sum + v * q[i]!, 0);
    const side = other.map((v, i) => v - along * q[i]!);
    const length = Math.hypot(...side);
    const rest = Math.sqrt(1 - similarity ** 2);
    return q.map((v, i) => v * similarity + (side[i]! / length) * rest);
  };

  /** A club's copy of a paper, with one passage per similarity given. */
  const paper = async (
    club: string,
    title: string,
    similarities: number[],
    options: { indexStatus?: string; model?: string } = {},
  ) => {
    const { id: paperId } = await prisma.paper.create({
      data: { doi: `10.5555/lib-${run}-${randomUUID()}`, title },
    });
    const copy = await prisma.workspacePaper.create({
      data: {
        workspaceId: ids[club]!,
        paperId,
        indexStatus: options.indexStatus ?? 'INDEXED',
      },
    });
    for (const [position, similarity] of similarities.entries()) {
      await prisma.$executeRaw`
        INSERT INTO paper_chunk
          (id, workspace_id, workspace_paper_id, position, section_heading,
           first_paragraph_id, last_paragraph_id, text, token_count,
           embedding, embedding_model)
        VALUES (uuidv7(), ${ids[club]}::uuid, ${copy.id}::uuid, ${position},
          ${`Section ${position}`}, ${`s${position}p0`}, ${`s${position}p1`},
          ${`${title}, passage ${position}`}, 10,
          ${`[${near(similarity).join(',')}]`}::vector,
          ${options.model ?? 'gemini-embedding-001'})`;
    }
    return copy.id;
  };

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = ownerPrisma();

    for (const name of ['nada', 'omar']) {
      const user = await prisma.user.create({
        data: {
          email: `${name}-${run}@search-test.example`,
          name,
          onboardedAt: new Date(),
        },
      });
      ids[name] = user.id;
      cookies[name] =
        `${SESSION_COOKIE_NAME}=${await app.get(SessionService).createSession(user.id)}`;
    }
    // nada is a member of all but B; omar of B only
    for (const [club, member, limit] of [
      ['A', 'nada', 1000],
      ['Empty', 'nada', 1000],
      ['Capped', 'nada', 0],
      ['Mixed', 'nada', 1000],
      ['B', 'omar', 1000],
    ] as const) {
      const workspace = await prisma.workspace.create({
        data: {
          slug: `lib-${run}-${club.toLowerCase()}`,
          name: `Library ${club}`,
          kind: 'CLUB',
          joinPolicy: 'APPROVAL_REQUIRED',
          aiMonthlyLimit: limit,
        },
      });
      ids[club] = workspace.id;
      await prisma.membership.create({
        data: { workspaceId: workspace.id, userId: ids[member]! },
      });
    }

    ids.close = await paper('A', 'Cedar rings', [0.3, 0.9, 0.7]);
    ids.closer = await paper('A', 'Cedar growth', [0.95]);
    ids.far = await paper('A', 'Solar panels', [0.2]);
    ids.indexing = await paper('A', 'Still indexing', [0.99], {
      indexStatus: 'INDEXING',
    });
    ids.oldModel = await paper('A', 'Old model', [0.99], { model: 'older' });
    // The closest passage of all is club B's
    ids.other = await paper('B', 'Secret draft of B', [1]);
    // Titles with every word of the question match by words too
    ids.words = await paper('Mixed', `${QUESTION}: a survey`, [0.7]);
    ids.meaning = await paper('Mixed', 'Forest age', [0.95]);
    ids.cappedWords = await paper('Capped', `${QUESTION}: a survey`, [0.7]);
    await paper('Capped', 'Forest age', [0.95]);
  }, 60_000);

  afterAll(async () => {
    await prisma.workspace.deleteMany({
      where: { slug: { startsWith: `lib-${run}-` } },
    });
    await prisma.paper.deleteMany({
      where: { doi: { startsWith: `10.5555/lib-${run}` } },
    });
    const userId = { in: [ids.nada!, ids.omar!] };
    await prisma.aiRun.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
    await app.close();
  });

  it('shows each close paper once, closest first, with its best passage', async () => {
    const results = await found('nada', 'A');

    expect(results.map((r) => [r.paper.title, r.snippet])).toEqual([
      [
        'Cedar growth',
        {
          parts: [{ text: 'Cedar growth, passage 0', isMatch: false }],
          sectionHeading: 'Section 0',
          paragraphId: 's0p0',
        },
      ],
      [
        'Cedar rings',
        {
          parts: [{ text: 'Cedar rings, passage 1', isMatch: false }],
          sectionHeading: 'Section 1',
          paragraphId: 's1p0',
        },
      ],
    ]);
  });

  it("never shows another club's passages, however close (isolation)", async () => {
    const inA = await found('nada', 'A');
    const inB = await found('omar', 'B');

    expect(inA.map((r) => r.paper.id)).not.toContain(ids.other);
    expect(inA.every((r) => r.paper.workspace.id === ids.A)).toBe(true);
    expect(inB.map((r) => r.paper.id)).toEqual([ids.other]);
  });

  it('answers a non-member 404, as if the club did not exist, and spends nothing', async () => {
    await search('omar', 'A').expect(404);
    await request(app.getHttpServer())
      .post(`/workspaces/${ids.A}/papers/search`)
      .send({ query: QUESTION })
      .expect(401);

    expect(
      await prisma.aiRun.count({
        where: { workspaceId: ids.A, userId: ids.omar },
      }),
    ).toBe(0);
  });

  it('is empty when nothing is close, and in a club with no papers', async () => {
    expect(await found('nada', 'A', `unrelated ${randomUUID()}`)).toEqual([]);
    expect(await found('nada', 'Empty')).toEqual([]);
  });

  describe('with papers found by words (task-105)', () => {
    const runs = () => prisma.aiRun.count({ where: { userId: ids.nada } });

    it('shows them first, then the ones close in meaning, none twice', async () => {
      const results = await found('nada', 'Mixed');
      expect(results.map((r) => r.paper.id)).toEqual([ids.words, ids.meaning]);
    });

    it('keeps quoted words exact, with no AI call', async () => {
      const before = await runs();
      const results = await found('nada', 'Mixed', `"${QUESTION}"`);
      expect(results.map((r) => r.paper.id)).toEqual([ids.words]);
      expect(await runs()).toBe(before);
    });

    it('still shows them when the club has no AI calls left', async () => {
      const results = await found('nada', 'Capped');
      expect(results.map((r) => r.paper.id)).toEqual([ids.cappedWords]);
    });

    it('makes no AI call when enough papers have the words', async () => {
      for (const n of [2, 3]) {
        await paper('Mixed', `${QUESTION}: part ${n}`, [0.7]);
      }
      const before = await runs();
      const results = await found('nada', 'Mixed');
      expect(results).toHaveLength(3);
      expect(results.map((r) => r.paper.id)).not.toContain(ids.meaning);
      expect(await runs()).toBe(before);
    });
  });

  it('refuses a question that is too short or too long', async () => {
    await search('nada', 'A', '  a ').expect(400);
    await search('nada', 'A', 'a'.repeat(301)).expect(400);
  });

  it('counts each search to the club, and stops at its monthly AI limit', async () => {
    const where = {
      workspaceId: ids.A,
      userId: ids.nada,
      feature: 'SEMANTIC_SEARCH',
    } as const;
    const before = await prisma.aiRun.count({ where });
    await found('nada', 'A');
    expect(await prisma.aiRun.count({ where })).toBe(before + 1);

    const refused = await search(
      'nada',
      'Capped',
      `unrelated ${randomUUID()}`,
    ).expect(429);
    expect((refused.body as ApiErrorResponse).message).toMatch(
      /used its 0 AI calls for this month/,
    );
  });
});
