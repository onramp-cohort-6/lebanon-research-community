import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import {
  PAPER_REVIEW_REASON_MAX,
  type NotificationListResponse,
  type PaperReviewListResponse,
} from '@repo/contracts';
import type { PrismaClient } from '@repo/db';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { PrismaService } from '../src/database/prisma.service';
import { ownerPrisma } from './owner-prisma';

// The platform admins' queue of papers a person must decide on (task-114),
// through the real API and Postgres. Fixtures are written as the owner.
describe('Paper review queue (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient;
  const run = randomUUID().slice(0, 8);
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};
  let n = 0;

  const call = (
    who: string,
    method: 'get' | 'post',
    path: string,
    body?: object,
  ) =>
    request(app.getHttpServer())
      [method](path)
      .set('Cookie', cookies[who] as string)
      .send(body);
  const decide = (who: string, item: string, body: object) =>
    call(who, 'post', `/paper-reviews/${item}/decision`, body);
  const accept = (authorPosition: number | null, replacesUserId?: string) => ({
    decision: 'ACCEPT',
    authorPosition,
    replacesUserId,
  });
  const refuse = { decision: 'REFUSE', reason: 'Your name is not on it.' };

  const paper = async () =>
    (
      await prisma.paper.create({
        data: {
          title: `Review paper ${run} ${++n}`,
          doi: `10.5555/review-${run}-${n}`,
          // Not public: the search suite counts changes to the whole index
          lookupStatus: 'NOT_FOUND',
          authors: {
            create: [
              { position: 0, name: 'R. Haddad' },
              { position: 1, name: 'Karim Saad' },
            ],
          },
        },
      })
    ).id;
  /** A submission waiting for a person, as the author check leaves it. */
  const waiting = async (who = 'author', paperId?: string) => {
    const id = paperId ?? (await paper());
    const submission = await prisma.paperSubmission.create({
      data: {
        submitterId: ids[who]!,
        kind: 'IDENTIFIER',
        status: 'IN_REVIEW',
        paperId: id,
        authorPosition: 0,
        reviewItems: { create: { reason: 'AUTHOR_UNCLEAR' } },
      },
      include: { reviewItems: true },
    });
    return {
      submission: submission.id,
      item: submission.reviewItems[0]!.id,
      paperId: id,
    };
  };
  const stateOf = async (w: { submission: string; paperId: string }) => ({
    status: (
      await prisma.paperSubmission.findUniqueOrThrow({
        where: { id: w.submission },
      })
    ).status,
    authors: await prisma.paperAuthorship.findMany({
      where: { paperId: w.paperId },
      select: { userId: true, position: true, source: true },
    }),
  });
  const auditOf = (item: string) =>
    prisma.auditLog.findMany({
      where: { detail: { path: ['reviewItemId'], equals: item } },
    });
  /** The whole open queue: other suites may leave entries of their own. */
  const openQueue = async (who = 'admin') => {
    const items: PaperReviewListResponse['items'] = [];
    let cursor: string | null = null;
    do {
      const page = (
        await call(
          who,
          'get',
          `/paper-reviews${cursor ? `?cursor=${cursor}` : ''}`,
        ).expect(200)
      ).body as PaperReviewListResponse;
      items.push(...page.items);
      cursor = page.nextCursor;
    } while (cursor);
    return items;
  };

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = ownerPrisma();
    for (const label of ['admin', 'admin2', 'author', 'holder', 'other']) {
      const user = await prisma.user.create({
        data: {
          email: `${label}-${run}@paper-review.example`,
          name: `${label} ${run}`,
          onboardedAt: new Date(),
          isPlatformAdmin: label.startsWith('admin'),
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
      where: { doi: { startsWith: `10.5555/review-${run}` } },
    });
    await app.close();
    await prisma.$disconnect();
  });

  it('lets only a platform admin open the queue or decide', async () => {
    const w = await waiting();
    for (const who of ['author', 'other']) {
      await call(who, 'get', '/paper-reviews').expect(403);
      await decide(who, w.item, accept(0)).expect(403);
      await decide(who, w.item, refuse).expect(403);
    }
    await request(app.getHttpServer()).get('/paper-reviews').expect(401);
    expect(await stateOf(w)).toEqual({ status: 'IN_REVIEW', authors: [] });
  });

  it('lists the oldest first, with the reason, the person and the authors', async () => {
    const first = await waiting();
    const second = await waiting('other');
    await prisma.paperReviewItem.update({
      where: { id: second.item },
      data: { createdAt: new Date('2020-01-01') },
    });
    await prisma.paperAuthorship.create({
      data: {
        paperId: first.paperId,
        userId: ids.holder!,
        position: 1,
        source: 'NAME',
      },
    });
    const items = await openQueue();
    const at = (id: string) => items.findIndex((i) => i.id === id);
    expect(at(second.item)).toBeGreaterThanOrEqual(0);
    expect(at(second.item)).toBeLessThan(at(first.item));
    expect(items[at(first.item)]).toMatchObject({
      reason: 'AUTHOR_UNCLEAR',
      submitter: { id: ids.author },
      suggestedPosition: 0,
      decision: null,
      paper: {
        id: first.paperId,
        authors: [
          { position: 0, name: 'R. Haddad', account: null },
          { position: 1, name: 'Karim Saad', account: { id: ids.holder } },
        ],
      },
    });
  });

  it('gives every entry once across pages', async () => {
    // All at the same time, so only the id orders them across the page's end
    const added: string[] = [];
    for (let i = 0; i < 25; i++) added.push((await waiting()).item);
    await prisma.paperReviewItem.updateMany({
      where: { id: { in: added } },
      data: { createdAt: new Date('2021-01-01') },
    });
    const items = await openQueue();
    expect(items.length).toBeGreaterThan(20);
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    expect(items).toHaveLength(
      await prisma.paperReviewItem.count({ where: { decision: null } }),
    );
  });

  it('goes on after an entry decided or taken back since the page before', async () => {
    for (let i = 0; i < 22; i++) await waiting();
    const pageOf = async (query: string) =>
      (await call('admin', 'get', `/paper-reviews?${query}`).expect(200))
        .body as PaperReviewListResponse;
    const first = await pageOf('status=OPEN');
    const rest = (await openQueue()).slice(20).map((i) => i.id);
    await decide('admin', first.items.at(-1)!.id, accept(null)).expect(204);
    const next = await pageOf(`cursor=${first.nextCursor}`);
    expect(next.items.length).toBeGreaterThan(0);
    expect(next.items.map((i) => i.id)).toEqual(rest.slice(0, 20));

    for (const item of first.items.slice(0, 19).concat(next.items)) {
      if (item.submitter.id === ids.author) {
        await decide('admin2', item.id, refuse).expect(204);
      }
    }
    const decided = await pageOf('status=DECIDED');
    const older = await pageOf(`status=DECIDED&cursor=${decided.nextCursor}`);
    expect(older.items.length).toBeGreaterThan(0);
    const at = (i: PaperReviewListResponse['items'][number]) =>
      new Date(i.decidedAt!).getTime();
    expect(at(older.items[0]!)).toBeLessThanOrEqual(at(decided.items.at(-1)!));
    const shown = new Set(decided.items.map((i) => i.id));
    expect(older.items.some((i) => shown.has(i.id))).toBe(false);
    for (const bad of ['nope', randomUUID()]) {
      await call('admin', 'get', `/paper-reviews?cursor=${bad}`).expect(400);
    }
  });

  it('accepts: the paper is theirs, the decision is recorded, they are told', async () => {
    const w = await waiting();
    await decide('admin', w.item, accept(0)).expect(204);
    expect(await stateOf(w)).toEqual({
      status: 'ACCEPTED',
      authors: [{ userId: ids.author, position: 0, source: 'REVIEW' }],
    });
    const [entry, ...more] = await auditOf(w.item);
    expect(more).toHaveLength(0);
    expect(entry).toMatchObject({
      actorId: ids.admin,
      action: 'PAPER_ACCEPTED',
      detail: { submitterId: ids.author, paperId: w.paperId },
    });
    expect(Date.now() - entry!.createdAt.getTime()).toBeLessThan(60_000);
    const bell = (await call('author', 'get', '/me/notifications').expect(200))
      .body as NotificationListResponse;
    expect(bell.notifications[0]).toMatchObject({
      kind: 'PAPER_ACCEPTED',
      href: `/papers/${w.paperId}`,
    });
    // The email waits for the consent check, which the notifications job does
    const row = await prisma.notification.findFirstOrThrow({
      where: { idempotencyKey: `paper-review:${w.item}` },
    });
    expect(row.emailStatus).not.toBe('NONE');
    expect((await openQueue()).map((i) => i.id)).not.toContain(w.item);
    const decided = (
      await call('admin2', 'get', '/paper-reviews?status=DECIDED').expect(200)
    ).body as PaperReviewListResponse;
    expect(decided.items[0]).toMatchObject({
      id: w.item,
      decision: 'ACCEPTED',
      decidedBy: { id: ids.admin },
    });
  });

  it('accepts someone the paper does not list, with no author of their own', async () => {
    const paperId = await paper();
    for (const who of ['author', 'other']) {
      const w = await waiting(who, paperId);
      await decide('admin', w.item, accept(null)).expect(204);
    }
    expect(
      await prisma.paperAuthorship.count({
        where: { paperId, position: null },
      }),
    ).toBe(2);
  });

  it('refuses only with a reason, and tells the submitter what it is', async () => {
    const w = await waiting();
    for (const reason of [undefined, '', '    ', 'no']) {
      await decide('admin', w.item, { decision: 'REFUSE', reason }).expect(400);
    }
    expect((await stateOf(w)).status).toBe('IN_REVIEW');
    await decide('admin', w.item, refuse).expect(204);
    expect(await stateOf(w)).toEqual({ status: 'REFUSED', authors: [] });
    expect((await auditOf(w.item))[0]).toMatchObject({
      action: 'PAPER_REFUSED',
      actorId: ids.admin,
      detail: { reason: refuse.reason },
    });
    const bell = (await call('author', 'get', '/me/notifications').expect(200))
      .body as NotificationListResponse;
    expect(bell.notifications[0]).toMatchObject({ kind: 'PAPER_REFUSED' });
    expect(bell.notifications[0]!.text).toContain(refuse.reason);
  });

  it('lets the first of two admins decide and tells the second', async () => {
    for (let i = 0; i < 5; i++) {
      const w = await waiting();
      const answers = await Promise.all([
        decide('admin', w.item, accept(0)),
        decide('admin2', w.item, refuse),
      ]);
      expect(answers.map((a) => a.status).sort()).toEqual([204, 409]);
      const won = answers[0].status === 204 ? 'ACCEPTED' : 'REFUSED';
      const state = await stateOf(w);
      expect(state.status).toBe(won);
      expect(state.authors).toHaveLength(won === 'ACCEPTED' ? 1 : 0);
      expect(await auditOf(w.item)).toHaveLength(1);
      expect(
        await prisma.notification.count({
          where: { idempotencyKey: `paper-review:${w.item}` },
        }),
      ).toBe(1);
    }
  });

  it('never lets an admin decide on their own paper', async () => {
    const w = await waiting('admin');
    await decide('admin', w.item, accept(0)).expect(403);
    await decide('admin', w.item, refuse).expect(403);
    expect((await stateOf(w)).status).toBe('IN_REVIEW');
    await decide('admin2', w.item, accept(0)).expect(204);
  });

  it('never lets an admin decide on an author they have', async () => {
    const paperId = await paper();
    const mine = await waiting('admin', paperId);
    await decide('admin2', mine.item, accept(0)).expect(204);

    const w = await waiting('author', paperId); // about author 0
    await decide('admin', w.item, refuse).expect(403);
    await decide('admin', w.item, accept(0, ids.admin)).expect(403);
    await decide('admin', w.item, accept(1)).expect(403);
    await decide('admin', w.item, accept(null)).expect(403);
    expect((await stateOf(w)).status).toBe('IN_REVIEW');
    expect((await stateOf(mine)).status).toBe('ACCEPTED');
    await decide('admin2', w.item, accept(0, ids.admin)).expect(204);

    // A co-author of the same paper is not a side in it
    const other = await waiting('other', await paper());
    await prisma.paperAuthorship.create({
      data: {
        paperId: other.paperId,
        userId: ids.admin!,
        position: 1,
        source: 'NAME',
      },
    });
    await decide('admin', other.item, accept(1, ids.admin)).expect(403);
    await decide('admin', other.item, accept(0)).expect(204);
  });

  it('shows the whole of the longest reason in the notification', async () => {
    const w = await waiting();
    const reason = 'x'.repeat(PAPER_REVIEW_REASON_MAX);
    await decide('admin', w.item, {
      decision: 'REFUSE',
      reason: `${reason}x`,
    }).expect(400);
    await decide('admin', w.item, { decision: 'REFUSE', reason }).expect(204);
    const { text } = await prisma.notification.findFirstOrThrow({
      where: { idempotencyKey: `paper-review:${w.item}` },
    });
    expect(text).toContain(reason);
  });

  // The person's own transaction is held open half way, so the order is certain
  it('does not deadlock with someone taking the paper back', async () => {
    const w = await waiting();
    const deciding = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM paper_submission WHERE id = ${w.submission}::uuid FOR UPDATE`;
      const answer = decide('admin', w.item, accept(0)).then((r) => r.status);
      await new Promise((done) => setTimeout(done, 400));
      await tx.paperSubmission.delete({ where: { id: w.submission } });
      return { answer };
    });
    expect(await deciding.answer).toBe(404);
  });

  it('does not deadlock with someone removing the author it moves', async () => {
    const paperId = await paper();
    const before = await waiting('holder', paperId);
    await decide('admin', before.item, accept(0)).expect(204);
    const w = await waiting('author', paperId);
    const deciding = await prisma.$transaction(async (tx) => {
      await tx.paperSubmission.delete({ where: { id: before.submission } });
      const answer = decide('admin', w.item, accept(0, ids.holder)).then(
        (r) => r.status,
      );
      await new Promise((done) => setTimeout(done, 400));
      await tx.paperAuthorship.deleteMany({
        where: { paperId, userId: ids.holder },
      });
      return { answer };
    });
    expect(await deciding.answer).toBe(204);
    expect((await stateOf(w)).authors).toEqual([
      { userId: ids.author, position: 0, source: 'REVIEW' },
    ]);
  });

  it('moves an author from one account to another only when told whose', async () => {
    const paperId = await paper();
    const before = await waiting('holder', paperId);
    await decide('admin', before.item, accept(0)).expect(204);

    const w = await waiting('author', paperId);
    await decide('admin', w.item, accept(0)).expect(409);
    await decide('admin', w.item, accept(0, ids.other)).expect(409);
    // Nobody has this one, so nobody can lose it
    await decide('admin', w.item, accept(1, ids.holder)).expect(409);
    expect((await stateOf(w)).status).toBe('IN_REVIEW');

    await decide('admin', w.item, accept(0, ids.holder)).expect(204);
    expect(await stateOf(w)).toEqual({
      status: 'ACCEPTED',
      authors: [{ userId: ids.author, position: 0, source: 'REVIEW' }],
    });
    expect((await stateOf(before)).status).toBe('REFUSED');
    expect((await auditOf(w.item))[0]!.detail).toMatchObject({
      movedFromUserId: ids.holder,
    });
    const bell = (await call('holder', 'get', '/me/notifications').expect(200))
      .body as NotificationListResponse;
    expect(bell.notifications[0]).toMatchObject({ kind: 'PAPER_REFUSED' });
  });

  it('answers 404 for an unknown entry and 400 for an author not on it', async () => {
    await decide('admin', randomUUID(), accept(0)).expect(404);
    const w = await waiting();
    await decide('admin', w.item, accept(2)).expect(400);
    await decide('admin', w.item, accept(-1)).expect(400);
    await decide('admin', w.item, accept(2 ** 31)).expect(400);
    expect((await stateOf(w)).status).toBe('IN_REVIEW');
  });

  // The database refuses too, whatever the API code does (cedar_app role)
  describe('row-level security', () => {
    let api: PrismaService;
    beforeAll(() => {
      api = app.get(PrismaService);
    });

    it('shows a submission to its submitter and admins, the queue to admins', async () => {
      const w = await waiting();
      const seen = (who: string) =>
        api.forUser(ids[who]!, async (tx) => [
          await tx.paperSubmission.count({ where: { id: w.submission } }),
          await tx.paperReviewItem.count({ where: { id: w.item } }),
        ]);
      expect(await seen('author')).toEqual([1, 0]);
      expect(await seen('other')).toEqual([0, 0]);
      expect(await seen('admin')).toEqual([1, 1]);
      expect(
        await api.paperSubmission.count({ where: { id: w.submission } }),
      ).toBe(0);
    });

    it('stops anyone accepting their own paper or taking an author', async () => {
      const w = await waiting();
      const author = ids.author!;
      const changed = await api.forUser(author, (tx) =>
        tx.paperSubmission.updateMany({
          where: { id: w.submission },
          data: { status: 'ACCEPTED' },
        }),
      );
      expect(changed.count).toBe(0);
      await expect(
        api.forUser(author, (tx) =>
          tx.paperAuthorship.create({
            data: { paperId: w.paperId, userId: author, source: 'NAME' },
          }),
        ),
      ).rejects.toThrow(/row-level security/i);
      const insert = (submitterId: string, status: string) =>
        api.forUser(author, async (tx) =>
          tx.paperSubmission.create({
            data: {
              submitterId,
              status,
              kind: 'IDENTIFIER',
              paperId: await paper(),
            },
          }),
        );
      await expect(insert(author, 'ACCEPTED')).rejects.toThrow(
        /row-level security/i,
      );
      await expect(insert(ids.other!, 'CHECKING')).rejects.toThrow(
        /row-level security/i,
      );
      await expect(insert(author, 'CHECKING')).resolves.toBeTruthy();
      await expect(
        api.forUser(
          author,
          (tx) =>
            tx.$queryRaw`SELECT * FROM app.decide_paper_review(${w.item}::uuid, true, 0, NULL, NULL)`,
        ),
      ).rejects.toThrow(/only a platform admin/i);
      expect((await stateOf(w)).status).toBe('IN_REVIEW');
    });
  });
});
