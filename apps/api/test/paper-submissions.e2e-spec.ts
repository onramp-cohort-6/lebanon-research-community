import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import { INestApplication } from '@nestjs/common';
import { Queue } from 'bullmq';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  PaperDetailResponse,
  PaperFeedResponse,
  PaperReviewListResponse,
  PaperSubmissionListResponse,
  PaperSubmissionResponse,
  ResearcherPaperListResponse,
} from '@repo/contracts';
import type { PrismaClient } from '@repo/db';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { PrismaService } from '../src/database/prisma.service';
import { PaperSubmissionsService } from '../src/publishing/paper-submissions.service';
import { PapersService } from '../src/papers/papers.service';
import { SearchDocumentsService } from '../src/search/search-documents.service';
import { PAPER_SUBMISSION_QUEUE } from '../src/publishing/publishing.constants';
import { ownerPrisma } from './owner-prisma';

// "This is my paper" (task-115), through the real API, queue and Postgres.
// Lookups are the fake: every paper it finds is by Rana Haddad and Karim Saad.
describe('Add my paper (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient;
  const run = randomUUID().slice(0, 8);
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};
  const people: Record<string, string> = {
    rana: 'Rana Haddad',
    rana2: 'Rana  HADDAD', // the same name, another account
    karim: 'Karim Saad',
    initial: 'R. Haddad',
    stranger: 'Layla Nasser',
    newcomer: 'Rana Haddad', // has not finished their profile
    admin: 'Admin Person',
  };
  let n = 0;
  const doi = (kind = 'ok') => `10.5555/mine-${run}-${kind}-${++n}`;

  const call = (
    who: string,
    method: 'get' | 'post' | 'delete',
    path: string,
    body?: object,
  ) =>
    request(app.getHttpServer())
      [method](path)
      .set('Cookie', cookies[who] as string)
      .send(body);
  const send = (who: string, identifier: string) =>
    call(who, 'post', '/paper-submissions', { identifier });
  const mine = async (who: string) =>
    (
      (await call(who, 'get', '/paper-submissions/mine').expect(200))
        .body as PaperSubmissionListResponse
    ).submissions;
  const profileOf = async (who: string, viewer = who, query = '') =>
    (
      await call(
        viewer,
        'get',
        `/researchers/${ids[who]}/papers${query}`,
      ).expect(200)
    ).body as ResearcherPaperListResponse;
  const onProfile = async (who: string, paperId: string) =>
    (await profileOf(who)).papers.some((p) => p.id === paperId);
  /** The row once the background check is done with it. */
  const checked = async (id: string) => {
    for (let i = 0; i < 100; i++) {
      const row = await prisma.paperSubmission.findUniqueOrThrow({
        where: { id },
        include: { reviewItems: true },
      });
      if (row.status !== 'CHECKING') return row;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`submission ${id} is still CHECKING after 10 s`);
  };
  const add = async (who: string, identifier: string) => {
    const sent = (await send(who, identifier).expect(201))
      .body as PaperSubmissionResponse;
    expect(sent.status).toBe('CHECKING');
    return checked(sent.id);
  };

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = ownerPrisma();
    for (const [label, name] of Object.entries(people)) {
      const user = await prisma.user.create({
        data: {
          email: `${label}-${run}@my-paper.example`,
          name,
          onboardedAt: label === 'newcomer' ? null : new Date(),
          isPlatformAdmin: label === 'admin',
        },
      });
      ids[label] = user.id;
      cookies[label] =
        `${SESSION_COOKIE_NAME}=${await app.get(SessionService).createSession(user.id)}`;
    }
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({
      where: { actorId: { in: Object.values(ids) } },
    });
    await prisma.user.deleteMany({ where: { id: { in: Object.values(ids) } } });
    await prisma.paper.deleteMany({
      where: { doi: { contains: `mine-${run}` } },
    });
    await app.close();
    await prisma.$disconnect();
  });

  it('puts a paper on the profile when one author has the same full name', async () => {
    const row = await add('rana', doi());
    expect(row).toMatchObject({ status: 'ACCEPTED', authorPosition: 0 });
    expect(row.reviewItems).toHaveLength(0);
    const { papers, total } = await profileOf('rana', 'stranger');
    expect(total).toBe(papers.length);
    expect(papers[0]).toMatchObject({
      id: row.paperId,
      type: 'PUBLISHED_PAPER',
    });
    // The paper page links that author, and only that one, to the account
    const page = (
      await call('stranger', 'get', `/papers/${row.paperId}`).expect(200)
    ).body as PaperDetailResponse;
    expect(page.authors).toEqual([
      { id: ids.rana, name: 'Rana Haddad' },
      { id: null, name: 'Karim Saad' },
    ]);
    // Accepted ones show on the profile, not as waiting
    expect((await mine('rana')).map((s) => s.id)).not.toContain(row.id);
  });

  it('links a paper already in the catalog instead of adding it twice', async () => {
    const id = doi();
    const first = await add('rana', id);
    const second = await add('karim', `https://doi.org/${id.toUpperCase()}`);
    expect(second).toMatchObject({
      status: 'ACCEPTED',
      paperId: first.paperId,
      authorPosition: 1,
    });
    expect(
      await prisma.paper.count({
        where: { doi: { equals: id, mode: 'insensitive' } },
      }),
    ).toBe(1);
    await send('rana', id).expect(409);
  });

  it('never puts a paper on the profile of someone the paper does not list', async () => {
    const row = await add('stranger', doi());
    expect(row).toMatchObject({ status: 'IN_REVIEW', authorPosition: null });
    expect(row.reviewItems).toHaveLength(1);
    expect(await onProfile('stranger', row.paperId)).toBe(false);
    expect((await mine('stranger'))[0]).toMatchObject({
      id: row.id,
      status: 'IN_REVIEW',
    });
    // Only a person changes that
    const { items } = (await call('admin', 'get', '/paper-reviews').expect(200))
      .body as PaperReviewListResponse;
    const item = items.find((i) => i.id === row.reviewItems[0]!.id);
    // The queue has pages; other suites may fill the first
    if (item) expect(item.suggestedPosition).toBeNull();
    await call(
      'admin',
      'post',
      `/paper-reviews/${row.reviewItems[0]!.id}/decision`,
      { decision: 'ACCEPT', authorPosition: null },
    ).expect(204);
    expect(await onProfile('stranger', row.paperId)).toBe(true);
  });

  it('asks a person about a name that is only close', async () => {
    const row = await add('initial', doi());
    expect(row).toMatchObject({ status: 'IN_REVIEW', authorPosition: 0 });
    expect(await onProfile('initial', row.paperId)).toBe(false);
  });

  it('asks a person when someone else already has that author', async () => {
    const id = doi();
    const first = await add('rana', id);
    const second = await add('rana2', id);
    expect(second).toMatchObject({ status: 'IN_REVIEW', authorPosition: 0 });
    expect(await onProfile('rana2', first.paperId)).toBe(false);
    expect(await onProfile('rana', first.paperId)).toBe(true);
  });

  it('gives an author to one of two people who ask at once', async () => {
    const id = doi();
    const rows = await Promise.all([add('rana', id), add('rana2', id)]);
    expect(rows.map((r) => r.status).sort()).toEqual(['ACCEPTED', 'IN_REVIEW']);
    expect(
      await prisma.paperAuthorship.count({
        where: { paperId: rows[0].paperId },
      }),
    ).toBe(1);
  });

  it('refuses an id that does not exist or is not a paper, and says why', async () => {
    const missing = await add('rana', doi('not-found'));
    expect(missing.status).toBe('REFUSED');
    const dataset = await add('rana', doi('dataset'));
    expect(dataset.status).toBe('REFUSED');
    const list = await mine('rana');
    const reason = (id: string) => list.find((s) => s.id === id)?.refusalReason;
    expect(reason(missing.id)).toMatch(/does not have this DOI/);
    expect(reason(dataset.id)).toMatch(/not a paper/);
    for (const row of [missing, dataset]) {
      expect(await onProfile('rana', row.paperId)).toBe(false);
      expect(row.reviewItems).toHaveLength(0);
    }
    // Neither is there to browse or find, and a missing one has no label
    const found = (
      await call(
        'rana',
        'get',
        `/papers?q=${encodeURIComponent(`"${run}-dataset"`)}`,
      ).expect(200)
    ).body as PaperFeedResponse;
    expect(found.papers).toHaveLength(0);
    expect(
      await app
        .get(SearchDocumentsService)
        .byIds('PAPER', [dataset.paperId, missing.paperId], false),
    ).toHaveLength(0);
    expect(
      await prisma.paper.findUniqueOrThrow({
        where: { id: missing.paperId },
        select: { type: true },
      }),
    ).toEqual({ type: null });
    await send('rana', 'my best paper').expect(400);
    await send('rana', '').expect(400);
  });

  it('lets a refused paper be sent again, as one request', async () => {
    const id = doi('not-found');
    const first = await add('rana', id);
    const again = await add('rana', id);
    expect(again.status).toBe('REFUSED');
    const same = (await mine('rana')).filter(
      (s) => s.paper.id === first.paperId,
    );
    expect(same.map((s) => s.id)).toEqual([again.id]);
  });

  it('labels an arXiv paper, and one from a repository, a preprint', async () => {
    const zenodo = await add('rana', `10.5281/zenodo.mine-${run}-${++n}`);
    const arxivId = `2401.${String(Math.floor(Math.random() * 1e5)).padStart(5, '0')}`;
    const arxiv = await add('rana', `https://arxiv.org/abs/${arxivId}`);
    const { papers } = await profileOf('rana');
    for (const row of [zenodo, arxiv]) {
      expect(papers.find((p) => p.id === row.paperId)?.type).toBe('PREPRINT');
    }
    await prisma.paper.deleteMany({ where: { arxivId } });
  });

  it('needs a finished profile and a session', async () => {
    await send('newcomer', doi()).expect(403);
    await request(app.getHttpServer())
      .post('/paper-submissions')
      .send({ identifier: doi() })
      .expect(401);
    await call('rana', 'get', `/researchers/${ids.newcomer}/papers`).expect(
      404,
    );
  });

  it('lets people remove their own link only, and add the paper again', async () => {
    const id = doi();
    const { paperId } = await add('rana', id);
    await call('karim', 'delete', `/papers/${paperId}/authorship`).expect(404);
    expect(await onProfile('rana', paperId)).toBe(true);
    await call('rana', 'delete', `/papers/${paperId}/authorship`).expect(204);
    expect(await onProfile('rana', paperId)).toBe(false);
    // The public paper stays
    await call('karim', 'get', `/papers/${paperId}`).expect(200);
    expect((await add('rana', id)).status).toBe('ACCEPTED');
  });

  it('lets only the sender take back a paper that waits', async () => {
    const row = await add('stranger', doi());
    await call('rana', 'delete', `/paper-submissions/${row.id}`).expect(404);
    expect((await mine('rana')).map((s) => s.id)).not.toContain(row.id);
    await call('stranger', 'delete', `/paper-submissions/${row.id}`).expect(
      204,
    );
    await call(
      'admin',
      'post',
      `/paper-reviews/${row.reviewItems[0]!.id}/decision`,
      { decision: 'ACCEPT', authorPosition: null },
    ).expect(404);
    // An accepted one is not taken back this way
    const accepted = await add('rana', doi());
    await call('rana', 'delete', `/paper-submissions/${accepted.id}`).expect(
      404,
    );
  });

  it('pages through a profile, each paper once', async () => {
    const papers = await Promise.all(
      Array.from({ length: 25 }, () =>
        prisma.paper.create({
          data: {
            title: `Paper of Karim ${++n}`,
            doi: doi(),
            lookupStatus: 'NOT_FOUND', // keeps it out of the search index
            authorships: {
              // The same time for all, so only the id orders them
              create: {
                userId: ids.karim!,
                position: 1,
                source: 'NAME',
                createdAt: new Date('2026-01-01'),
              },
            },
          },
        }),
      ),
    );
    const first = await profileOf('karim');
    const second = await profileOf(
      'karim',
      'karim',
      `?cursor=${first.nextCursor}`,
    );
    const seen = [...first.papers, ...second.papers].map((p) => p.id);
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen).toHaveLength(first.total);
    expect(seen).toEqual(expect.arrayContaining(papers.map((p) => p.id)));
    expect(second.nextCursor).toBeNull();

    // The paper the first page ended on is gone: the next page is the same
    await prisma.paperAuthorship.deleteMany({
      where: { userId: ids.karim, paperId: first.papers.at(-1)!.id },
    });
    const again = await profileOf(
      'karim',
      'karim',
      `?cursor=${first.nextCursor}`,
    );
    expect(again.papers.map((p) => p.id)).toEqual(
      second.papers.map((p) => p.id),
    );
    await call(
      'karim',
      'get',
      `/researchers/${ids.karim}/papers?cursor=${randomUUID()}`,
    ).expect(400);
  });

  it('checks again a submission whose job was lost, and only once', async () => {
    const paper = await prisma.paper.create({
      data: { title: 'Lost check', doi: doi() },
    });
    const { id } = await prisma.paperSubmission.create({
      data: {
        submitterId: ids.rana!,
        paperId: paper.id,
        kind: 'IDENTIFIER',
        createdAt: new Date(Date.now() - 10 * 60 * 1000),
      },
    });
    const service = app.get(PaperSubmissionsService);
    expect(await service.requeueStuck()).toBeGreaterThanOrEqual(1);
    expect((await checked(id)).status).toBe('ACCEPTED');
    const job = { submissionId: id, submitterId: ids.rana! };
    expect(await service.check(job, false)).toBe('SKIPPED');
    expect(
      await app
        .get<Queue>(getQueueToken(PAPER_SUBMISSION_QUEUE))
        .getJobSchedulers(),
    ).toHaveLength(1);
  });

  it('asks again when Crossref is down, and only the last time gives up', async () => {
    const paper = await prisma.paper.create({
      data: { title: 'Down', doi: doi('unavailable') },
    });
    const { id } = await prisma.paperSubmission.create({
      data: { submitterId: ids.rana!, paperId: paper.id, kind: 'IDENTIFIER' },
    });
    const service = app.get(PaperSubmissionsService);
    const job = { submissionId: id, submitterId: ids.rana! };
    await expect(service.check(job, false)).rejects.toThrow(/unavailable/);
    expect((await mine('rana')).find((s) => s.id === id)?.status).toBe(
      'CHECKING',
    );
    expect(await service.check(job, true)).toBe('REFUSED');
    expect(
      (await mine('rana')).find((s) => s.id === id)?.refusalReason,
    ).toMatch(/did not answer/);
  });

  it('does not accept a paper it could not check for being a dataset', async () => {
    const paper = await prisma.paper.create({
      data: {
        title: 'Type unknown',
        doi: doi('dataset'),
        lookupStatus: 'FOUND',
        authors: { create: { position: 0, name: 'Rana Haddad' } },
      },
    });
    const { id } = await prisma.paperSubmission.create({
      data: { submitterId: ids.rana!, paperId: paper.id, kind: 'IDENTIFIER' },
    });
    const down = jest
      .spyOn(app.get(PapersService), 'fillType')
      .mockRejectedValue(new Error('Crossref is down'));
    const service = app.get(PaperSubmissionsService);
    const job = { submissionId: id, submitterId: ids.rana! };
    await expect(service.check(job, false)).rejects.toThrow(/down/);
    expect(await service.check(job, true)).toBe('REFUSED');
    down.mockRestore();
    expect(await onProfile('rana', paper.id)).toBe(false);
  });

  it('tells search when a paper turns out not to be one', async () => {
    const paper = await prisma.paper.create({
      data: { title: 'Old dataset', doi: doi(), lookupStatus: 'FOUND' },
    });
    // The app under test may take the row at once, so look inside a transaction
    const [before, after] = await prisma.$transaction(async (tx) => {
      const count = async () =>
        (
          await tx.$queryRaw<
            { n: bigint }[]
          >`SELECT count(*) AS n FROM search_outbox WHERE entity_id = ${paper.id}::uuid`
        )[0]!.n;
      await tx.$executeRaw`DELETE FROM search_outbox WHERE entity_id = ${paper.id}::uuid`;
      await tx.paper.update({
        where: { id: paper.id },
        data: { type: 'PREPRINT' },
      });
      const labelled = await count();
      await tx.paper.update({
        where: { id: paper.id },
        data: { type: 'OTHER' },
      });
      return [labelled, await count()];
    });
    expect(before).toBe(0n);
    expect(after).toBe(1n);
  });

  it('gives papers saved before types their type, once', async () => {
    const make = (kind: string) =>
      prisma.paper.create({
        data: { title: 'Old', doi: doi(kind), lookupStatus: 'FOUND' },
      });
    const [old, gone] = [await make('ok'), await make('not-found')];
    await app.get(PapersService).fillTypes();
    const typeOf = (id: string) =>
      prisma.paper.findUniqueOrThrow({
        where: { id },
        select: { type: true, typeCheckedAt: true },
      });
    expect((await typeOf(old.id)).type).toBe('PUBLISHED_PAPER');
    const unknown = await typeOf(gone.id);
    expect(unknown.type).toBeNull();
    expect(unknown.typeCheckedAt).not.toBeNull();
  });

  it('lets nobody finish the check of another person’s submission', async () => {
    const paper = await prisma.paper.create({
      data: { title: 'Mine', doi: doi() },
    });
    const { id } = await prisma.paperSubmission.create({
      data: { submitterId: ids.rana!, paperId: paper.id, kind: 'IDENTIFIER' },
    });
    const [answer] = await app
      .get(PrismaService)
      .forUser(
        ids.karim!,
        (tx) =>
          tx.$queryRaw<
            { status: string | null }[]
          >`SELECT app.finish_paper_check(${id}::uuid, 'SAME', 0, NULL) AS status`,
      );
    expect(answer!.status).toBeNull();
    expect(
      (await prisma.paperSubmission.findUniqueOrThrow({ where: { id } }))
        .status,
    ).toBe('CHECKING');
  });
});
