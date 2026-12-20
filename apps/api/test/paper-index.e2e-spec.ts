import { randomInt, randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  PaperReaderResponse,
  UploadCreateResponse,
  WorkspacePaperListResponse,
  WorkspacePaperResponse,
} from '@repo/contracts';
import type { PrismaClient } from '@repo/db';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { PrismaService } from '../src/database/prisma.service';
import { buildPdf } from '../src/papers/indexing/test-pdf';
import { PAPER_INDEX_QUEUE } from '../src/papers/papers.constants';
import { ownerPrisma } from './owner-prisma';

// Indexing a club's paper through the real API, queue, Postgres (pgvector)
// and storage (task-20). The AI is the fake provider and arXiv the fake PDF
// source (NODE_ENV=test): nothing leaves the machine.
// Each test waits for a background job: a DOI paper waits about 3 s for its
// lookup, a PDF is read in a child process
jest.setTimeout(30_000);

describe('Paper indexing (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient; // the owner: fixtures and checks
  const run = randomUUID().slice(0, 8);
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};

  const as = (who: string) => {
    const agent = request(app.getHttpServer());
    const cookie = cookies[who] as string;
    return {
      get: (path: string) => agent.get(path).set('Cookie', cookie),
      post: (path: string, body?: object) =>
        agent.post(path).set('Cookie', cookie).send(body),
    };
  };
  const paperIn = async (club: string, id: string) =>
    (
      (await as('nada').get(`/workspaces/${ids[club]}/papers`).expect(200))
        .body as WorkspacePaperListResponse
    ).papers.find((p) => p.id === id)!;
  // Waits until the paper's indexing finishes, either way. It watches the
  // database, then reads the paper once through the API: polling the API
  // would hit its rate limit.
  const settled = async (club: string, id: string) => {
    for (let i = 0; i < 250; i++) {
      const row = await prisma.workspacePaper.findUnique({ where: { id } });
      if (row?.indexStatus === 'INDEXED' || row?.indexStatus === 'FAILED')
        return paperIn(club, id);
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`paper ${id} was not indexed in 25 s`);
  };
  const arxivIds: string[] = [];
  const add = async (club: string, body: object) =>
    (
      (
        await as('nada')
          .post(`/workspaces/${ids[club]}/papers`, body)
          .expect(201)
      ).body as WorkspacePaperResponse
    ).id;
  const chunksOf = (workspacePaperId: string) =>
    prisma.$queryRaw<
      {
        workspace_id: string;
        position: number;
        section_heading: string | null;
        text: string;
        has_embedding: boolean;
        embedding_model: string;
      }[]
    >`SELECT workspace_id::text, position, section_heading, text,
             embedding IS NOT NULL AS has_embedding, embedding_model
        FROM paper_chunk WHERE workspace_paper_id = ${workspacePaperId}::uuid
       ORDER BY position`;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = ownerPrisma();

    const nada = await prisma.user.create({
      data: {
        email: `nada-${run}@index-test.example`,
        name: 'nada',
        onboardedAt: new Date(),
      },
    });
    ids.nada = nada.id;
    cookies.nada = `${SESSION_COOKIE_NAME}=${await app.get(SessionService).createSession(nada.id)}`;
    // omar is a plain member of club Capped, and of nothing else
    const omar = await prisma.user.create({
      data: {
        email: `omar-${run}@index-test.example`,
        name: 'omar',
        onboardedAt: new Date(),
      },
    });
    ids.omar = omar.id;
    cookies.omar = `${SESSION_COOKIE_NAME}=${await app.get(SessionService).createSession(omar.id)}`;
    // nada moderates both clubs; club Capped has no AI calls left this month
    for (const [label, limit] of [
      ['A', 1000],
      ['Capped', 0],
    ] as const) {
      const w = await prisma.workspace.create({
        data: {
          slug: `idx-${run}-${label.toLowerCase()}`,
          name: `Index ${label}`,
          kind: 'CLUB',
          joinPolicy: 'APPROVAL_REQUIRED',
          aiMonthlyLimit: limit,
        },
      });
      ids[label] = w.id;
      await prisma.membership.create({
        data: { workspaceId: w.id, userId: nada.id, role: 'MODERATOR' },
      });
      if (label === 'Capped') {
        await prisma.membership.create({
          data: { workspaceId: w.id, userId: omar.id, role: 'MEMBER' },
        });
      }
    }
  });

  afterAll(async () => {
    await prisma.workspace.deleteMany({
      where: { slug: { startsWith: `idx-${run}-` } },
    });
    await prisma.paper.deleteMany({
      where: {
        OR: [
          { doi: { contains: `idx-${run}` } },
          { arxivId: { in: arxivIds } },
        ],
      },
    });
    await prisma.aiRun.deleteMany({
      where: { userId: { in: [ids.nada!, ids.omar!] } },
    });
    await prisma.storedFile.deleteMany({ where: { ownerId: ids.nada } });
    await prisma.user.deleteMany({
      where: { id: { in: [ids.nada!, ids.omar!] } },
    });
    await prisma.$disconnect();
    await app.close();
  });

  it('indexes a DOI paper from its title and abstract, for its club only', async () => {
    const id = await add('A', {
      source: 'DOI',
      identifier: `10.5555/idx-${run}`,
    });

    const paper = await settled('A', id);

    expect(paper.index).toMatchObject({
      status: 'INDEXED',
      source: 'ABSTRACT',
      indexedChunks: 1,
      totalChunks: 1,
      failureReason: null,
    });
    const chunks = await chunksOf(id);
    expect(chunks).toEqual([
      {
        workspace_id: ids.A,
        position: 0,
        section_heading: 'Abstract',
        text: `Fake title for 10.5555/idx-${run}. A fake abstract.`,
        has_embedding: true,
        embedding_model: 'gemini-embedding-001',
      },
    ]);
    // The embedding call is metered to the club under its own feature
    const runs = await prisma.aiRun.findMany({
      where: { workspaceId: ids.A, feature: 'PAPER_INDEX' },
    });
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ userId: ids.nada, status: 'OK' });
  });

  it('indexes an arXiv paper from the full text of its PDF', async () => {
    const arxivId = `2502.${randomInt(10000, 99999)}`;
    arxivIds.push(arxivId);
    const id = await add('A', { source: 'ARXIV', identifier: arxivId });

    const paper = await settled('A', id);

    expect(paper.index).toMatchObject({
      status: 'INDEXED',
      source: 'ARXIV_PDF',
    });
    const chunks = await chunksOf(id);
    // The fake PDF's sections: its front matter and Abstract, 1 Introduction, 2 Results
    expect(chunks.map((c) => c.section_heading)).toEqual([
      null,
      'Abstract',
      'Introduction',
      'Results',
    ]);
    expect(paper.index.totalChunks).toBe(chunks.length);
    ids.arxivCopy = id;
  });

  it('serves the extracted sections to the reader, with paragraph ids for citations', async () => {
    const res = await as('nada')
      .get(`/workspaces/${ids.A}/papers/${ids.arxivCopy}/text`)
      .expect(200);
    const reader = res.body as PaperReaderResponse;
    // The full text has its own Abstract section, so no separate abstract
    // card repeats it (review of #50)
    expect(reader.abstract).toBe('');

    expect(reader.sections.map((s) => [s.number, s.heading])).toEqual([
      ['', ''],
      ['', 'Abstract'],
      ['1', 'Introduction'],
      ['2', 'Results'],
    ]);
    expect(reader.sections[2]!.paragraphs[0]).toEqual({
      id: 's2p0',
      // Each line of the fake PDF ends a sentence, so each is a paragraph
      text: 'Its sections are short, so each one makes a single chunk.',
    });
    // Every chunk points at paragraphs the reader serves
    const served = new Set(
      reader.sections.flatMap((s) => s.paragraphs.map((p) => p.id)),
    );
    const chunks = await prisma.paperChunk.findMany({
      where: { workspacePaperId: ids.arxivCopy },
    });
    for (const c of chunks) {
      expect(served.has(c.firstParagraphId)).toBe(true);
      expect(served.has(c.lastParagraphId)).toBe(true);
    }
  });

  it('fails at once for an arXiv ID arXiv does not have', async () => {
    const arxivId = `0000.${randomInt(10000, 99999)}`;
    arxivIds.push(arxivId);
    const id = await add('A', { source: 'ARXIV', identifier: arxivId });

    const paper = await settled('A', id);

    // At once: three tries would take 15 s and more
    expect(paper.index).toMatchObject({
      status: 'FAILED',
      failureReason: `arXiv has no paper with the ID ${arxivId}, so there is no PDF to index.`,
    });
  });

  it("indexes an uploaded PDF draft and gives it the PDF's title", async () => {
    const pdf = buildPdf([
      [
        { text: 'Cedar Growth in Mount Lebanon', size: 20 },
        { text: 'Abstract' },
        { text: 'We measured the growth of cedar trees in three forests' },
        { text: 'over ten years, with rings counted from core samples.' },
        { text: '1 Introduction' },
        { text: 'Cedars of Lebanon grow slowly and live for centuries.' },
        { text: 'Their growth tells how the climate changed in the region.' },
      ],
    ]);
    const upload = (
      await as('nada')
        .post('/files/uploads', {
          purpose: 'PAPER_PDF',
          contentType: 'application/pdf',
          sizeBytes: pdf.byteLength,
          fileName: 'cedars.pdf',
          workspaceId: ids.A,
        })
        .expect(201)
    ).body as UploadCreateResponse;
    // The browser's step: PUT the bytes straight to storage
    const put = await fetch(upload.uploadUrl, {
      method: 'PUT',
      headers: upload.headers,
      body: Buffer.from(pdf),
    });
    expect(put.status).toBe(200);
    await as('nada').post(`/files/${upload.fileId}/complete`).expect(201);

    const id = await add('A', { source: 'PDF', fileId: upload.fileId });
    const paper = await settled('A', id);

    expect(paper).toMatchObject({
      isDraft: true,
      title: 'Cedar Growth in Mount Lebanon',
      index: { status: 'INDEXED', source: 'PDF' },
    });
    expect((await chunksOf(id)).length).toBeGreaterThan(0);
  });

  it('stops at the monthly AI limit and shows why, with no retry (decision Q2 B)', async () => {
    const id = await add('Capped', {
      source: 'DOI',
      identifier: `10.5555/idx-${run}-capped`,
    });

    const paper = await settled('Capped', id);

    expect(paper.index.status).toBe('FAILED');
    expect(paper.index.failureReason).toMatch(
      /used its 0 AI calls for this month/,
    );
    expect(await chunksOf(id)).toEqual([]);
    ids.cappedCopy = id;
  });

  it('lets any member retry a failed paper, once, and only a failed one', async () => {
    // A non-member does not see the paper at all
    await as('omar')
      .post(`/workspaces/${ids.A}/papers/${ids.arxivCopy}/reindex`)
      .expect(404);

    const res = await as('omar')
      .post(`/workspaces/${ids.Capped}/papers/${ids.cappedCopy}/reindex`)
      .expect(202);
    expect((res.body as WorkspacePaperResponse).index).toMatchObject({
      status: 'QUEUED',
      failureReason: null,
    });
    // The job runs as omar, still over the limit, so it fails again
    const again = await settled('Capped', ids.cappedCopy!);
    expect(again.index.failureReason).toMatch(/used its 0 AI calls/);

    // The queue down: 503, and the paper is FAILED again, so Retry still works
    const queue = app.get<Queue>(getQueueToken(PAPER_INDEX_QUEUE));
    const add = jest
      .spyOn(queue, 'add')
      .mockRejectedValueOnce(new Error('Redis is down'));
    await as('omar')
      .post(`/workspaces/${ids.Capped}/papers/${ids.cappedCopy}/reindex`)
      .expect(503);
    add.mockRestore();
    expect((await paperIn('Capped', ids.cappedCopy!)).index).toMatchObject({
      status: 'FAILED',
      failureReason: 'Indexing could not be started. Press Retry.',
    });

    // An indexed paper cannot be re-run, so nobody spends the AI calls twice
    await as('nada')
      .post(`/workspaces/${ids.A}/papers/${ids.arxivCopy}/reindex`)
      .expect(409);
  });

  it("keeps a club's chunks out of another club's scope (row-level security)", async () => {
    const [chunk] = await prisma.paperChunk.findMany({
      where: { workspaceId: ids.A },
      take: 1,
    });
    const app_ = app.get(PrismaService);
    const seenFromA = await app_.forWorkspace(ids.A!, ids.nada!, (tx) =>
      tx.paperChunk.count({ where: { id: chunk!.id } }),
    );
    // Raw SQL skips forWorkspace's filter, so only the database rule is left
    const seenFromCapped = await app_.forWorkspace(
      ids.Capped!,
      ids.nada!,
      (tx) =>
        tx.$queryRaw<{ n: number }[]>`
          SELECT count(*)::int AS n FROM paper_chunk WHERE id = ${chunk!.id}::uuid`,
    );
    expect(seenFromA).toBe(1);
    expect(seenFromCapped[0]!.n).toBe(0);
  });
});
