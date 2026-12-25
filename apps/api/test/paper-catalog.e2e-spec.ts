import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import {
  paperDetailResponseSchema,
  paperFeedResponseSchema,
  type CollectionResponse,
  type PaperDetailResponse,
  type PaperFeedResponse,
  type WorkspacePaperListResponse,
} from '@repo/contracts';
import type { PrismaClient } from '@repo/db';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { ownerPrisma } from './owner-prisma';

// The public catalog through the real API and Postgres (task-50): what shows,
// in which order, and that nothing of a club's ever does. The papers under
// test share a made-up word and a topic of their own, so other rows in the
// database do not matter.
jest.setTimeout(30_000);

describe('Public paper catalog (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient; // the owner: fixtures
  const run = randomUUID().slice(0, 8);
  const word = `zq${run.replace(/\d/g, (d) => 'ghijklmnop'[Number(d)]!)}`;
  const topic = `cat-${run}`;
  const secret = `secret${run}`; // written only in club data
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};
  const papers: Record<string, string> = {};
  const clubs: string[] = [];
  const copies: Record<string, string> = {};

  const person = async (label: string) => {
    const u = await prisma.user.create({
      data: {
        email: `${label}-${run}@catalog-test.example`,
        name: label,
        onboardedAt: new Date(),
      },
    });
    ids[label] = u.id;
    const session = await app.get(SessionService).createSession(u.id);
    cookies[label] = `${SESSION_COOKIE_NAME}=${session}`;
  };
  const get = (who: string, path: string) =>
    request(app.getHttpServer())
      .get(path)
      .set('Cookie', cookies[who] as string);
  const list = async (query: Record<string, string>, who = 'reader') =>
    (
      await get(who, `/papers?${new URLSearchParams(query).toString()}`).expect(
        200,
      )
    ).body as PaperFeedResponse;
  const open = async (id: string, who = 'reader') =>
    (await get(who, `/papers/${id}`).expect(200)).body as PaperDetailResponse;
  const names = (feed: PaperFeedResponse) =>
    feed.papers.map(
      (p) => Object.entries(papers).find(([, id]) => id === p.id)?.[0],
    );

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = ownerPrisma();
    for (const label of ['reader', 'outsider']) await person(label);

    const { subtopics } = await prisma.topic.create({
      data: {
        slug: topic,
        name: `Catalog ${run}`,
        position: 1000,
        subtopics: {
          create: ['one', 'two'].map((name, position) => ({
            slug: `${topic}-${name}`,
            name,
            position,
          })),
        },
      },
      include: { subtopics: { orderBy: { position: 'asc' } } },
    });
    const [one, two] = subtopics.map((s) => s.id) as [string, string];

    const paper = async (
      label: string,
      data: Parameters<typeof prisma.paper.create>[0]['data'],
      tags: string[] = [],
    ) => {
      const row = await prisma.paper.create({
        data: {
          doi: `10.5555/cat-${run}-${label.toLowerCase()}`,
          lookupStatus: 'FOUND',
          subtopics: { create: tags.map((subtopicId) => ({ subtopicId })) },
          ...data,
        },
      });
      papers[label] = row.id;
    };
    await paper(
      'title',
      {
        title: `Rivers and the ${word}`,
        abstract: 'About water.',
        year: 2020,
        citationCount: 5,
        venue: 'Venue',
        takeaway: 'Rivers matter.',
        authors: {
          create: [
            { position: 1, name: 'Second Author' },
            { position: 0, name: 'First Author' },
          ],
        },
      },
      [two, one],
    );
    await paper(
      'abstract',
      {
        title: 'Mountains',
        abstract: `A study of the ${word}.`,
        year: 2024,
        citationCount: 90,
      },
      [one],
    );
    await paper('untagged', { title: `Undated ${word}` });
    for (const status of ['PENDING', 'NOT_FOUND', 'FAILED']) {
      await paper(
        status,
        { title: `${status} ${word}`, lookupStatus: status, year: 2026 },
        [one],
      );
    }

    // The outsider's club holds one of the papers, and a private draft
    for (const [label, member] of [
      ['mine', 'reader'],
      ['theirs', 'outsider'],
    ] as const) {
      const club = await prisma.workspace.create({
        data: {
          slug: `cat-${run}-${label}`,
          name: `${secret} ${label}`,
          kind: 'CLUB',
          joinPolicy: 'OPEN',
        },
      });
      clubs.push(club.id);
      await prisma.membership.create({
        data: { workspaceId: club.id, userId: ids[member]!, role: 'MEMBER' },
      });
      copies[label] = (
        await prisma.workspacePaper.create({
          data: { workspaceId: club.id, paperId: papers.title },
        })
      ).id;
      const pdf = await prisma.storedFile.create({
        data: {
          ownerId: ids[member]!,
          workspaceId: club.id,
          purpose: 'PAPER_PDF',
          status: 'READY',
          objectKey: `paper-pdfs/${randomUUID()}.pdf`,
          contentType: 'application/pdf',
          sizeBytes: 1000,
          originalName: `${secret}.pdf`,
          uploadedAt: new Date(),
        },
      });
      const draft = await prisma.workspacePaper.create({
        data: {
          workspaceId: club.id,
          pdfFileId: pdf.id,
          title: `Draft ${word} ${secret}`,
        },
      });
      copies[`draft-${label}`] = draft.id;
    }
  });

  afterAll(async () => {
    await prisma.workspace.deleteMany({ where: { id: { in: clubs } } });
    await prisma.user.deleteMany({ where: { id: { in: Object.values(ids) } } });
    await prisma.paper.deleteMany({
      where: { doi: { startsWith: `10.5555/cat-${run}` } },
    });
    await prisma.topic.deleteMany({ where: { slug: topic } });
    await prisma.$disconnect();
    await app.close();
  });

  it('needs a session', async () => {
    await request(app.getHttpServer()).get('/papers').expect(401);
    await request(app.getHttpServer())
      .get(`/papers/${papers.title}`)
      .expect(401);
  });

  it('finds words in the title and the abstract, the title first', async () => {
    expect(names(await list({ q: word }))).toEqual([
      'untagged',
      'title',
      'abstract',
    ]);
    expect(names(await list({ q: `mountain ${word}` }))).toEqual(['abstract']);
    expect(names(await list({ q: `${word} -mountains -rivers` }))).toEqual([
      'untagged',
    ]);
  });

  it('finds nothing for common words or odd input, and never fails', async () => {
    for (const q of ['the', `-${word}`, `"`, `'; drop`, `& | !`]) {
      const feed = await list({ q });
      expect(names(feed).filter(Boolean)).toEqual([]);
    }
    await get('reader', '/papers?q=%00').expect(400);
  });

  it('sorts by year or citations, unknown last', async () => {
    expect(names(await list({ q: word, sort: 'new' }))).toEqual([
      'abstract',
      'title',
      'untagged',
    ]);
    expect(names(await list({ q: word, sort: 'cited' }))).toEqual([
      'abstract',
      'title',
      'untagged',
    ]);
  });

  it('filters by topic, alone or with words', async () => {
    expect(names(await list({ topic }))).toEqual(['abstract', 'title']);
    expect(names(await list({ topic, q: 'river' }))).toEqual(['title']);
    const unknown = await get('reader', '/papers?topic=nope').expect(400);
    expect(unknown.body).toMatchObject({ message: 'Unknown topic: nope.' });
  });

  it.each([{}, { sort: 'cited' }, { q: 'paging' }] as Record<string, string>[])(
    'pages through every paper once: %j',
    async (filters) => {
      // 45 papers with the same year, count and rank: only the id tells them
      // apart
      await prisma.paper.createMany({
        data: Array.from({ length: 45 }, (_, n) => ({
          doi: `10.5555/cat-${run}-page-${n}`,
          title: `Paging ${word}`,
          lookupStatus: 'FOUND',
          year: 2021,
          citationCount: 7,
        })),
        skipDuplicates: true,
      });
      const q = `${filters.q ?? ''} ${word}`.trim();
      const seen: string[] = [];
      const sizes: number[] = [];
      let cursor: string | null = null;
      do {
        const feed = await list({
          ...filters,
          q,
          ...(cursor ? { cursor } : {}),
        });
        seen.push(...feed.papers.map((p) => p.id));
        sizes.push(feed.papers.length);
        cursor = feed.nextCursor;
      } while (cursor && sizes.length < 10);
      const total = filters.q ? 45 : 48;
      expect(sizes).toEqual([20, 20, total - 40]);
      expect(new Set(seen).size).toBe(total);

      await get('reader', '/papers?cursor=abc').expect(400);
    },
  );

  it('hides papers whose details were not found', async () => {
    const all = await list({ topic });
    expect(names(all)).not.toEqual(expect.arrayContaining(['PENDING']));
    for (const status of ['PENDING', 'NOT_FOUND', 'FAILED']) {
      const found = await list({ q: `"${status.replace('_', ' ')} ${word}"` });
      expect(names(found)).toEqual([]);
    }
  });

  it('opens a paper with its public details and similar papers', async () => {
    const paper = await open(papers.title!);
    expect(paperDetailResponseSchema.safeParse(paper).error).toBeUndefined();
    expect(paper).toMatchObject({
      title: `Rivers and the ${word}`,
      abstract: 'About water.',
      takeaway: 'Rivers matter.',
      citationCount: 5,
      topic,
      subtopics: ['one', 'two'],
      doi: `10.5555/cat-${run}-title`,
      authors: [
        { id: null, name: 'First Author' },
        { id: null, name: 'Second Author' },
      ],
    });
    expect(paper.similar.map((p) => p.id)).toEqual([papers.abstract]);

    const untagged = await open(papers.untagged!);
    expect(untagged).toMatchObject({
      topic: null,
      takeaway: null,
      citationCount: null,
      similar: [],
    });
  });

  it('answers 404 for an unknown id and for a draft’s id', async () => {
    await get('reader', `/papers/${randomUUID()}`).expect(404);
    // Even its own club's member: a draft is not in the catalog
    for (const id of [copies['draft-mine'], copies['draft-theirs']]) {
      await get('reader', `/papers/${id}`).expect(404);
    }
    await get('reader', '/papers/not-an-id').expect(400);
  });

  it('never shows a draft or another club, to anyone', async () => {
    const feed = await list({ q: word });
    expect(paperFeedResponseSchema.safeParse(feed).error).toBeUndefined();
    const paper = await open(papers.title!);
    for (const body of [feed.papers, [paper]]) {
      const text = JSON.stringify(body);
      expect(text).not.toContain('Draft');
      expect(text).not.toContain(`${secret} theirs`);
      expect(text).not.toContain(copies.theirs);
    }
    // The caller's own copy is there: the check above looked at the right card
    expect(paper.workspaceCopies).toEqual([
      {
        workspaceSlug: `cat-${run}-mine`,
        workspaceName: `${secret} mine`,
        workspacePaperId: copies.mine,
      },
    ]);
    expect((await list({ q: secret })).papers).toEqual([]);
  });

  it('names each paper’s topics in a club’s library, once each, for its filter', async () => {
    const [club] = clubs; // the reader's
    const { papers: library } = (
      await get('reader', `/workspaces/${club}/papers`).expect(200)
    ).body as WorkspacePaperListResponse;
    const topicsOf = (id?: string) => library.find((p) => p.id === id)?.topics;
    expect(topicsOf(copies.mine)).toEqual([topic]); // two subtopics, one topic
    expect(topicsOf(copies['draft-mine'])).toEqual([]);
  });

  it('shows which of my reading lists hold a paper, not anyone else’s', async () => {
    const created = await request(app.getHttpServer())
      .post('/me/collections')
      .set('Cookie', cookies.reader as string)
      .send({ name: 'Thesis' })
      .expect(201);
    const { id } = created.body as CollectionResponse;
    await request(app.getHttpServer())
      .put(`/papers/${papers.title}/collections`)
      .set('Cookie', cookies.reader as string)
      .send({ collectionIds: [id] })
      .expect(200);

    expect((await open(papers.title!)).viewerCollectionIds).toEqual([id]);
    expect((await open(papers.title!, 'outsider')).viewerCollectionIds).toEqual(
      [],
    );
  });
});
