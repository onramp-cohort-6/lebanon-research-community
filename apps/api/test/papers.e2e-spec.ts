import { randomInt, randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  PaperDetailResponse,
  WorkspacePaperListResponse,
  WorkspacePaperResponse,
} from '@repo/contracts';
import { FAKE_TAKEAWAY } from '../src/ai/fake.provider';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import type { PrismaClient } from '@repo/db';
import { ownerPrisma } from './owner-prisma';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import {
  PAPER_INDEX_QUEUE,
  PAPER_LOOKUP_QUEUE,
} from '../src/papers/papers.constants';
import { PapersService } from '../src/papers/papers.service';
import type { PaperIndexJob } from '../src/papers/indexing/paper-index.service';

// The club library through the real API and Postgres (task-17). Lookups use
// the fake (NODE_ENV=test): no call reaches Crossref or arXiv.
describe('Club library (e2e)', () => {
  let app: INestApplication<App>;
  // Fixtures write as the owner: the app under test is bound by row-level
  // security as cedar_app (task-26, test/owner-prisma.ts)
  let prisma: PrismaClient;
  const run = randomUUID().slice(0, 8);
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};
  const doi = `10.5555/Run-${run}`; // upper-case on purpose: stored lower
  const arxiv = `2501.${randomInt(10000, 99999)}`;

  const person = async (label: string) => {
    const u = await prisma.user.create({
      data: {
        email: `${label}-${run}@library-test.example`,
        name: label,
        onboardedAt: new Date(),
      },
    });
    ids[label] = u.id;
    const session = await app.get(SessionService).createSession(u.id);
    cookies[label] = `${SESSION_COOKIE_NAME}=${session}`;
  };
  const club = async (
    label: string,
    members: [string, 'ADMIN' | 'MODERATOR' | 'MEMBER'][],
  ) => {
    const w = await prisma.workspace.create({
      data: {
        slug: `lib-${run}-${label.toLowerCase()}`,
        name: `Club ${label}`,
        kind: 'CLUB',
        joinPolicy: 'APPROVAL_REQUIRED',
      },
    });
    ids[label] = w.id;
    await prisma.membership.createMany({
      data: members.map(([who, role]) => ({
        workspaceId: w.id,
        userId: ids[who]!,
        role,
      })),
    });
  };
  const as = (who: string) => {
    const agent = request(app.getHttpServer());
    const cookie = cookies[who] as string;
    return {
      get: (path: string) => agent.get(path).set('Cookie', cookie),
      post: (path: string, body?: object) =>
        agent.post(path).set('Cookie', cookie).send(body),
      delete: (path: string) => agent.delete(path).set('Cookie', cookie),
    };
  };
  const library = async (who: string, club: string) =>
    (
      (await as(who).get(`/workspaces/${ids[club]}/papers`).expect(200))
        .body as WorkspacePaperListResponse
    ).papers;
  // A READY paper PDF of this club, as the upload flow leaves it
  const pdfIn = async (club: string, owner: string) =>
    (
      await prisma.storedFile.create({
        data: {
          ownerId: ids[owner]!,
          workspaceId: ids[club]!,
          purpose: 'PAPER_PDF',
          status: 'READY',
          objectKey: `paper-pdfs/${randomUUID()}.pdf`,
          contentType: 'application/pdf',
          sizeBytes: 1000,
          originalName: 'draft.pdf',
          uploadedAt: new Date(),
        },
      })
    ).id;
  const until = async (check: () => Promise<boolean>) => {
    // A queue worker can take a few seconds to pick a job up on a busy CI runner
    for (let i = 0; i < 150; i++) {
      if (await check()) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error('timed out waiting for the background job');
  };

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = ownerPrisma();

    // mona moderates A, mira is a plain member of A, bilal runs B
    for (const label of ['mona', 'mira', 'bilal']) await person(label);
    await club('A', [
      ['mona', 'MODERATOR'],
      ['mira', 'MEMBER'],
    ]);
    await club('B', [['bilal', 'ADMIN']]);
  });

  afterAll(async () => {
    await prisma.workspace.deleteMany({
      where: { slug: { startsWith: `lib-${run}-` } },
    });
    await prisma.paper.deleteMany({
      where: {
        OR: [{ doi: { contains: `run-${run}` } }, { arxivId: arxiv }],
      },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [ids.mona!, ids.mira!, ids.bilal!] } },
    });
    await prisma.$disconnect();
    await app.close();
  });

  it('lets a MEMBER read the library but not add to it (403)', async () => {
    await as('mira').get(`/workspaces/${ids.A}/papers`).expect(200);
    await as('mira')
      .post(`/workspaces/${ids.A}/papers`, { source: 'DOI', identifier: doi })
      .expect(403);
  });

  it('adds a paper by DOI at once, then fills its details in the background', async () => {
    const res = await as('mona')
      .post(`/workspaces/${ids.A}/papers`, {
        source: 'DOI',
        identifier: `https://doi.org/${doi}`,
      })
      .expect(201);
    const added = res.body as WorkspacePaperResponse;
    expect(added).toMatchObject({
      doi: doi.toLowerCase(),
      isDraft: false,
      lookupStatus: 'PENDING',
      title: `DOI ${doi.toLowerCase()}`,
      index: { status: 'QUEUED' },
      addedBy: { id: ids.mona, name: 'mona' },
    });
    ids.doiCopyA = added.id;

    await until(async () =>
      (await library('mona', 'A')).some((p) => p.lookupStatus === 'FOUND'),
    );
    const [found] = await library('mira', 'A');
    expect(found).toMatchObject({
      title: `Fake title for ${doi.toLowerCase()}`,
      authors: ['Rana Haddad', 'Karim Saad'],
      year: 2024,
      venue: 'Fake Journal',
    });
  }, 20_000);

  // The AI's part (task-50), with the fake provider
  const publicPaper = async (id: string) =>
    (await as('mira').get(`/papers/${id}`).expect(200))
      .body as PaperDetailResponse;

  it('gives the paper found topics and a takeaway, for its public page', async () => {
    const { id } = await prisma.paper.findUniqueOrThrow({
      where: { doi: doi.toLowerCase() },
    });
    await until(async () => (await publicPaper(id)).takeaway !== null);
    const described = await publicPaper(id);
    expect(described.takeaway).toBe(FAKE_TAKEAWAY);
    const first = await prisma.subtopic.findMany({
      orderBy: [{ topic: { position: 'asc' } }, { position: 'asc' }],
      take: 2,
    });
    expect(described.subtopics).toEqual(first.map((s) => s.name));
    // Metered with no club and no person: only public text was sent
    const runs = await prisma.aiRun.findMany({
      where: { feature: 'PAPER_DESCRIBE' },
    });
    expect(runs.length).toBeGreaterThan(0);
    expect(runs.every((r) => !r.workspaceId && !r.userId)).toBe(true);
  }, 20_000);

  it('describes a paper found earlier when another club adds it', async () => {
    const paper = await prisma.paper.create({
      data: {
        doi: `10.5555/run-${run}-older`,
        title: 'Found before task-50',
        abstract: 'An abstract.',
        lookupStatus: 'FOUND',
      },
    });
    expect((await publicPaper(paper.id)).takeaway).toBeNull();
    await as('bilal')
      .post(`/workspaces/${ids.B}/papers`, {
        source: 'DOI',
        identifier: paper.doi!,
      })
      .expect(201);
    await until(async () => (await publicPaper(paper.id)).takeaway !== null);
    // Leave B's library as the next tests expect it
    const copy = (await library('bilal', 'B')).find((p) => p.doi === paper.doi);
    await as('bilal')
      .delete(`/workspaces/${ids.B}/papers/${copy!.id}`)
      .expect(204);
  }, 20_000);

  it('queues the indexing job with the workspace it belongs to', async () => {
    const queue = app.get<Queue<PaperIndexJob>>(
      getQueueToken(PAPER_INDEX_QUEUE),
    );
    const jobs = await queue.getJobs([
      'waiting',
      'active',
      'completed',
      'delayed',
    ]);
    const job = jobs.find((j) => j.data.workspacePaperId === ids.doiCopyA);
    // One job per run, named after it
    expect(job?.id).toBe(`index-${job?.data.runId}`);
    // The job acts for the member who added it (task-20)
    expect(job?.data).toEqual({
      workspaceId: ids.A,
      workspacePaperId: ids.doiCopyA,
      userId: ids.mona,
      runId: expect.any(String) as string, // its indexing run
    });
  });

  it('refuses the same paper twice in one library (409)', async () => {
    const res = await as('mona')
      .post(`/workspaces/${ids.A}/papers`, {
        source: 'DOI',
        identifier: doi.toLowerCase(),
      })
      .expect(409);
    expect(res.body).toMatchObject({
      message: 'This paper is already in this library.',
    });
  });

  it('shares one catalog row between the workspaces that add a paper', async () => {
    await as('bilal')
      .post(`/workspaces/${ids.B}/papers`, { source: 'DOI', identifier: doi })
      .expect(201);
    expect(
      await prisma.paper.count({ where: { doi: doi.toLowerCase() } }),
    ).toBe(1);
    expect((await library('bilal', 'B')).map((p) => p.doi)).toEqual([
      doi.toLowerCase(),
    ]);
  });

  it('gives two clubs adding the same new paper at once one catalog row', async () => {
    const raced = `10.5555/run-${run}-race`;
    const [inA, inB] = await Promise.all([
      as('mona').post(`/workspaces/${ids.A}/papers`, {
        source: 'DOI',
        identifier: raced,
      }),
      as('bilal').post(`/workspaces/${ids.B}/papers`, {
        source: 'DOI',
        identifier: raced,
      }),
    ]);
    expect([inA.status, inB.status]).toEqual([201, 201]);
    expect(await prisma.paper.count({ where: { doi: raced } })).toBe(1);
  });

  it('stores an arXiv id without its version', async () => {
    const res = await as('mona')
      .post(`/workspaces/${ids.A}/papers`, {
        source: 'ARXIV',
        identifier: `arXiv:${arxiv}v3`,
      })
      .expect(201);
    expect((res.body as WorkspacePaperResponse).arxivId).toBe(arxiv);
  });

  it('marks an identifier the lookup cannot find as NOT_FOUND', async () => {
    await as('mona')
      .post(`/workspaces/${ids.A}/papers`, {
        source: 'DOI',
        identifier: `10.5555/run-${run}-not-found`,
      })
      .expect(201);
    await until(async () =>
      (await library('mona', 'A')).some((p) => p.lookupStatus === 'NOT_FOUND'),
    );
  }, 20_000);

  // A paper added while the queue refuses its lookup, as when Redis is down
  const addUnqueued = async (identifier: string) => {
    const queue = app.get<Queue>(getQueueToken(PAPER_LOOKUP_QUEUE));
    const add = jest
      .spyOn(queue, 'add')
      .mockRejectedValueOnce(new Error('Redis is down'));
    await as('mona')
      .post(`/workspaces/${ids.A}/papers`, { source: 'DOI', identifier })
      .expect(201);
    add.mockRestore();
    const paper = await prisma.paper.findUniqueOrThrow({
      where: { doi: identifier },
    });
    return { queue, paperId: paper.id, jobId: `lookup-${paper.id}` };
  };
  const age = (paperId: string) =>
    prisma.paper.update({
      where: { id: paperId },
      data: { createdAt: new Date(Date.now() - 10 * 60 * 1000) },
    });
  const statusOf = async (paperId: string) =>
    (await prisma.paper.findUniqueOrThrow({ where: { id: paperId } }))
      .lookupStatus;

  it('looks up a paper whose lookup could not be queued, once it is old enough (task-74)', async () => {
    const { queue, paperId, jobId } = await addUnqueued(
      `10.5555/run-${run}-stuck`,
    );
    const papers = app.get(PapersService);

    await papers.requeueStuckLookups(); // too young for the sweep
    expect(await queue.getJob(jobId)).toBeUndefined();
    expect(await statusOf(paperId)).toBe('PENDING');

    await age(paperId);
    await papers.requeueStuckLookups();
    await until(async () => (await statusOf(paperId)) !== 'PENDING');
    expect(await statusOf(paperId)).toBe('FOUND');
  }, 20_000);

  it('does not queue a lookup that is already queued (task-74)', async () => {
    const { queue, paperId, jobId } = await addUnqueued(
      `10.5555/run-${run}-queued`,
    );
    // Its lookup is already on the queue, held back so that it stays there
    await queue.add('lookup', { paperId }, { jobId, delay: 60_000 });
    await age(paperId);

    await app.get(PapersService).requeueStuckLookups();

    const job = await queue.getJob(jobId);
    expect(await job?.getState()).toBe('delayed');
    expect(await statusOf(paperId)).toBe('PENDING');
    await job?.remove();
  });

  it('schedules the sweep every 5 minutes (task-74)', async () => {
    const queue = app.get<Queue>(getQueueToken(PAPER_LOOKUP_QUEUE));
    expect(await queue.getJobScheduler('paper-lookup-sweep')).toMatchObject({
      name: 'sweep',
      every: 300_000,
    });
  });

  it('refuses text that is not a DOI (400)', async () => {
    await as('mona')
      .post(`/workspaces/${ids.A}/papers`, {
        source: 'DOI',
        identifier: 'not a doi',
      })
      .expect(400);
  });

  it('keeps a PDF draft private to its workspace', async () => {
    const fileId = await pdfIn('A', 'mona');
    const res = await as('mona')
      .post(`/workspaces/${ids.A}/papers`, { source: 'PDF', fileId })
      .expect(201);
    const draft = res.body as WorkspacePaperResponse;
    expect(draft).toMatchObject({
      isDraft: true,
      title: 'Untitled',
      lookupStatus: null,
      pdfUrl: `/files/${fileId}/content`,
    });
    ids.draft = draft.id;
    ids.draftFile = fileId;

    expect((await library('mira', 'A')).map((p) => p.id)).toContain(draft.id);
    expect((await library('bilal', 'B')).map((p) => p.id)).not.toContain(
      draft.id,
    );
    // Not through B's own library, and not through A's routes as an outsider
    await as('bilal')
      .get(`/workspaces/${ids.B}/papers/${draft.id}/text`)
      .expect(404);
    await as('bilal')
      .get(`/workspaces/${ids.A}/papers/${draft.id}/text`)
      .expect(404);
    await as('mira')
      .get(`/workspaces/${ids.A}/papers/${draft.id}/text`)
      .expect(200);
  });

  it("refuses a PDF of another workspace's library (400)", async () => {
    const fileInB = await pdfIn('B', 'bilal');
    await as('bilal')
      .post(`/workspaces/${ids.A}/papers`, { source: 'PDF', fileId: fileInB })
      .expect(404); // bilal is not in A at all
    const monaFileInB = await pdfIn('B', 'mona');
    await as('mona')
      .post(`/workspaces/${ids.A}/papers`, {
        source: 'PDF',
        fileId: monaFileInB,
      })
      .expect(400);
  });

  it("serves a paper PDF only to its workspace's members", async () => {
    const opened = await as('mira')
      .get(`/files/${ids.draftFile}/content`)
      .expect(302);
    // Never cached, so another account on the same browser cannot reuse it
    expect(opened.headers['cache-control']).toBe('no-store');
    await as('bilal').get(`/files/${ids.draftFile}/content`).expect(404);
  });

  it('lets only a moderator or admin upload a PDF to the library', async () => {
    const upload = {
      purpose: 'PAPER_PDF',
      contentType: 'application/pdf',
      sizeBytes: 1000,
      fileName: 'paper.pdf',
    };
    await as('mona').post('/files/uploads', upload).expect(400); // no workspace
    await as('mira')
      .post('/files/uploads', { ...upload, workspaceId: ids.A })
      .expect(403);
    await as('bilal')
      .post('/files/uploads', { ...upload, workspaceId: ids.A })
      .expect(404);
    const res = await as('mona')
      .post('/files/uploads', { ...upload, workspaceId: ids.A })
      .expect(201);
    const file = await prisma.storedFile.findUniqueOrThrow({
      where: { id: (res.body as { fileId: string }).fileId },
    });
    expect(file.workspaceId).toBe(ids.A);
  });

  it('lets a moderator remove a paper, a draft with its PDF row; a member gets 403', async () => {
    await as('mira')
      .delete(`/workspaces/${ids.A}/papers/${ids.draft}`)
      .expect(403);
    await as('mona')
      .delete(`/workspaces/${ids.A}/papers/${ids.draft}`)
      .expect(204);
    expect((await library('mona', 'A')).map((p) => p.id)).not.toContain(
      ids.draft,
    );
    expect(
      await prisma.storedFile.findUnique({ where: { id: ids.draftFile } }),
    ).toBeNull();
    await as('bilal')
      .delete(`/workspaces/${ids.B}/papers/${ids.doiCopyA}`)
      .expect(404);
  });
});
