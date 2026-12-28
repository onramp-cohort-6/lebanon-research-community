import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  LibrarySearchResponse,
  LibrarySearchResult,
} from '@repo/contracts';
import type { PrismaClient } from '@repo/db';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { ownerPrisma } from './owner-prisma';

// What a library search finds by words, through the real API and Postgres
// full-text search (task-24). The passages here have no vector, so the search
// by meaning that follows a few matches (task-105) adds nothing
describe('Library keyword search (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient; // the owner: fixtures and checks
  const run = randomUUID().slice(0, 8);
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};

  const search = (who: string, club: string, query?: string) =>
    request(app.getHttpServer())
      .post(`/workspaces/${ids[club]}/papers/search`)
      .set('Cookie', cookies[who] ?? '')
      .send({ query });
  const found = async (who: string, club: string, q: string) =>
    ((await search(who, club, q).expect(200)).body as LibrarySearchResponse)
      .results;
  const titles = (results: LibrarySearchResult[]) =>
    results.map((r) => r.paper.title);
  const matched = (result: LibrarySearchResult) =>
    result.snippet?.parts.filter((p) => p.isMatch).map((p) => p.text);

  /** A club's copy of a paper, with its passages. */
  const paper = async (
    club: string,
    details: { title: string; abstract?: string; authors?: string[] },
    passages: string[] = [],
    indexStatus = 'INDEXED',
  ) => {
    const { authors = [], ...rest } = details;
    const { id: paperId } = await prisma.paper.create({
      data: {
        ...rest,
        doi: `10.5555/key-${run}-${randomUUID()}`,
        authors: {
          create: authors.map((name, position) => ({ name, position })),
        },
      },
    });
    const copy = await prisma.workspacePaper.create({
      data: { workspaceId: ids[club]!, paperId, indexStatus },
    });
    await prisma.paperChunk.createMany({
      data: passages.map((text, position) => ({
        workspaceId: ids[club]!,
        workspacePaperId: copy.id,
        position,
        sectionHeading: `Section ${position}`,
        firstParagraphId: `s${position}p0`,
        lastParagraphId: `s${position}p1`,
        text,
        tokenCount: 10,
        embeddingModel: 'none',
      })),
    });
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
          email: `${name}-${run}@keyword-test.example`,
          name,
          onboardedAt: new Date(),
        },
      });
      ids[name] = user.id;
      cookies[name] =
        `${SESSION_COOKIE_NAME}=${await app.get(SessionService).createSession(user.id)}`;
    }
    // nada is a member of A and Many; omar of B only
    for (const [club, member] of [
      ['A', 'nada'],
      ['Many', 'nada'],
      ['B', 'omar'],
    ] as const) {
      const workspace = await prisma.workspace.create({
        data: {
          slug: `key-${run}-${club.toLowerCase()}`,
          name: `Keyword ${club}`,
          kind: 'CLUB',
          joinPolicy: 'APPROVAL_REQUIRED',
        },
      });
      ids[club] = workspace.id;
      await prisma.membership.create({
        data: { workspaceId: workspace.id, userId: ids[member]! },
      });
    }

    ids.inText = await paper('A', { title: 'Mountain forests' }, [
      'We visited many places.',
      'The cedar tree is old. We counted the growth rings of each cedar.',
    ]);
    ids.inTitle = await paper('A', {
      title: 'Cedar decline',
      authors: ['Rima Haddad', 'Karim Aoun'],
    });
    ids.inAbstract = await paper(
      'A',
      {
        title: 'Drought',
        abstract: 'Dry summers and the olive harvest in the south.',
      },
      [],
      'QUEUED',
    );
    ids.dashed = await paper('A', {
      title: 'Quince orchards - frost in Akkar',
    });
    ids.reindexing = await paper(
      'A',
      { title: 'Half read' },
      ['Quinoa grows fast.'],
      'INDEXING',
    );
    // B has two papers with the words A's members look for
    ids.secret = await paper('B', { title: 'Cedar draft of B' }, [
      'Secret cedar rings.',
    ]);
    ids.secret2 = await paper('B', { title: 'Second of B' }, ['More cedar.']);
  }, 60_000);

  afterAll(async () => {
    await prisma.workspace.deleteMany({
      where: { slug: { startsWith: `key-${run}-` } },
    });
    await prisma.paper.deleteMany({
      where: { doi: { startsWith: `10.5555/key-${run}` } },
    });
    const userId = { in: [ids.nada!, ids.omar!] };
    await prisma.aiRun.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
    await app.close();
  });

  it('puts a match in the title before one in the text', async () => {
    expect(titles(await found('nada', 'A', 'cedar'))).toEqual([
      'Cedar decline',
      'Mountain forests',
    ]);
  });

  it('shows the best passage with the matching words marked (AC 1)', async () => {
    const [result] = await found('nada', 'A', 'growth ring');

    expect(result!.paper.id).toBe(ids.inText);
    expect(result!.snippet).toMatchObject({
      sectionHeading: 'Section 1',
      paragraphId: 's1p0',
    });
    // "ring" finds "rings": words match by their stem
    expect(matched(result!)).toEqual(['growth', 'rings']);
  });

  it.each([
    'Quince orchards - frost in Akkar',
    'frost - quince',
    '- frost quince',
    'quince --- frost',
  ])('takes a dash with spaces around it for punctuation: %s', async (q) => {
    const results = await found('nada', 'A', q);
    expect(results.map((r) => r.paper.id)).toEqual([ids.dashed]);
  });

  it('still leaves out papers with a -word', async () => {
    expect(await found('nada', 'A', 'quince -frost')).toEqual([]);
  });

  it('finds a paper by its authors, with no snippet', async () => {
    const results = await found('nada', 'A', 'haddad cedar');
    expect(titles(results)).toEqual(['Cedar decline']);
    expect(results[0]!.snippet).toBeNull();
  });

  it('finds a paper by its abstract before it is indexed', async () => {
    const [result] = await found('nada', 'A', 'olive');
    expect(result!.paper.id).toBe(ids.inAbstract);
    expect(result!.snippet).toMatchObject({
      sectionHeading: 'Abstract',
      paragraphId: null,
    });
    expect(matched(result!)).toEqual(['olive']);
  });

  it('leaves out the text of a paper still being indexed', async () => {
    expect(await found('nada', 'A', 'quinoa')).toEqual([]);
  });

  it("never shows another club's papers (AC 2, isolation)", async () => {
    const inA = await found('nada', 'A', 'cedar');
    expect(inA).toHaveLength(2);
    expect(inA.every((r) => r.paper.workspace.id === ids.A)).toBe(true);
    expect(await found('nada', 'A', 'secret')).toEqual([]);

    const inB = await found('omar', 'B', 'cedar');
    expect(inB.map((r) => r.paper.id).sort()).toEqual(
      [ids.secret, ids.secret2].sort(),
    );
  });

  it('answers a non-member 404 and a visitor 401', async () => {
    await search('omar', 'A', 'cedar').expect(404);
    await search('nobody', 'A', 'cedar').expect(401);
  });

  it('needs every word, and understands quotes, OR and minus', async () => {
    expect(await found('nada', 'A', 'cedar olive')).toEqual([]);
    expect(await found('nada', 'A', '"growth rings"')).toHaveLength(1);
    expect(await found('nada', 'A', '"rings growth"')).toEqual([]);
    expect(await found('nada', 'A', 'olive OR rings')).toHaveLength(2);
    expect(titles(await found('nada', 'A', 'cedar -decline'))).toEqual([
      'Mountain forests',
    ]);
  });

  it.each(['the', '-cedar', '!!', `' & | :* (`, '100%'])(
    'finds nothing, without an error, for %p',
    async (q) => {
      expect(await found('nada', 'A', q)).toEqual([]);
    },
  );

  it('refuses a search that is missing, too short, too long or not text', async () => {
    await search('nada', 'A').expect(400);
    await search('nada', 'A', ' a ').expect(400);
    await search('nada', 'A', 'a'.repeat(301)).expect(400);
    await search('nada', 'A', 'ced\0ar').expect(400);
  });

  it('shows at most 20 papers', async () => {
    for (let i = 0; i < 21; i++) await paper('Many', { title: `Walnut ${i}` });
    expect(await found('nada', 'Many', 'walnut')).toHaveLength(20);
  });
});
