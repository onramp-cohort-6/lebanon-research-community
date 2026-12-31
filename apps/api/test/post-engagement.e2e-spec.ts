import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import {
  postCommentListResponseSchema,
  postCommentResponseSchema,
  postFeedResponseSchema,
  postReactionResponseSchema,
  postResponseSchema,
} from '@repo/contracts';
import type { PrismaClient } from '@repo/db';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import {
  COMMENTS_PAGE_SIZE,
  SAVED_PAGE_SIZE,
} from '../src/posts/post-engagement.service';
import { ownerPrisma } from './owner-prisma';

// Comments and reactions (task-59) and saved posts (task-108) through the real
// API and Postgres.
jest.setTimeout(30_000);

describe('Comments, reactions and saved posts (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient; // the owner: fixtures
  const run = randomUUID().slice(0, 8);
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};

  const person = async (label: string, onboardedAt: Date | null) => {
    const user = await prisma.user.create({
      data: {
        email: `${label}-${run}@engagement-test.example`,
        name: label,
        onboardedAt,
      },
    });
    ids[label] = user.id;
    const session = await app.get(SessionService).createSession(user.id);
    cookies[label] = `${SESSION_COOKIE_NAME}=${session}`;
  };
  const newPost = async (inClub = false) =>
    (
      await prisma.post.create({
        data: {
          authorUserId: ids.author!,
          category: 'DISCUSSION',
          visibility: inClub ? 'WORKSPACE' : 'PUBLIC',
          workspaceId: inClub ? ids.club! : null,
          body: 'A post',
        },
      })
    ).id;

  type Method = 'get' | 'post' | 'put' | 'delete';
  const as = (who: string, method: Method, path: string) =>
    request(app.getHttpServer())[method](path).set('Cookie', cookies[who]!);
  const comment = async (who: string, post: string, body: object) =>
    postCommentResponseSchema.parse(
      (await as(who, 'post', `/posts/${post}/comments`).send(body).expect(201))
        .body,
    );
  const thread = async (who: string, post: string, cursor = '') =>
    postCommentListResponseSchema.parse(
      (
        await as(
          who,
          'get',
          `/posts/${post}/comments${cursor && `?cursor=${cursor}`}`,
        ).expect(200)
      ).body,
    );
  const react = async (who: string, post: string, type: string) =>
    postReactionResponseSchema.parse(
      (
        await as(who, 'put', `/posts/${post}/reaction`)
          .send({ type })
          .expect(200)
      ).body,
    );
  const open = async (who: string, post: string) =>
    postResponseSchema.parse(
      (await as(who, 'get', `/posts/${post}`).expect(200)).body,
    );
  const saved = async (who: string, cursor = '') =>
    postFeedResponseSchema.parse(
      (
        await as(
          who,
          'get',
          `/me/saved-posts${cursor && `?cursor=${cursor}`}`,
        ).expect(200)
      ).body,
    );
  const savedIds = async (who: string) =>
    (await saved(who)).posts.map((p) => p.id);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = ownerPrisma();
    for (const label of ['author', 'member', 'outsider', 'saver']) {
      await person(label, new Date());
    }
    await person('newcomer', null);
    const club = await prisma.workspace.create({
      data: {
        slug: `engagement-${run}`,
        name: 'Engagement club',
        kind: 'CLUB',
        joinPolicy: 'APPROVAL_REQUIRED',
      },
    });
    ids.club = club.id;
    await prisma.membership.createMany({
      data: ['author', 'member', 'saver'].map((who) => ({
        workspaceId: club.id,
        userId: ids[who]!,
        role: 'MEMBER' as const,
      })),
    });
  });

  afterAll(async () => {
    await prisma.workspace.deleteMany({ where: { slug: `engagement-${run}` } });
    await prisma.user.deleteMany({
      where: { email: { endsWith: `-${run}@engagement-test.example` } },
    });
    await prisma.$disconnect();
    await app.close();
  });

  describe('comments', () => {
    it('take a comment and a reply, one level deep, and count both on the post', async () => {
      const post = await newPost();
      const first = await comment('member', post, { body: ' First ' });
      expect(first).toMatchObject({
        body: 'First',
        parentId: null,
        author: { id: ids.member, name: 'member' },
        viewerCanDelete: true,
      });
      const reply = await comment('author', post, {
        body: 'Thanks',
        parentId: first.id,
      });
      await comment('outsider', post, { body: 'Second' });
      await as('member', 'post', `/posts/${post}/comments`)
        .send({ body: 'Too deep', parentId: reply.id })
        .expect(400);

      const { comments, total } = await thread('author', post);
      expect(comments.map((c) => c.body)).toEqual(['Second', 'First']);
      expect(comments[1]!.replies).toEqual([reply]);
      expect(total).toBe(3);
      expect((await open('member', post)).commentCount).toBe(3);
    });

    it('refuse a reply to a comment of another post, and an empty or too long one', async () => {
      const [post, other] = [await newPost(), await newPost()];
      const elsewhere = await comment('member', other, { body: 'Elsewhere' });
      const send = (body: object) =>
        as('member', 'post', `/posts/${post}/comments`).send(body);
      await send({ body: 'Reply', parentId: elsewhere.id }).expect(404);
      for (const body of ['  ', 'x'.repeat(2001), 'a\0b']) {
        await send({ body }).expect(400);
      }
    });

    it('ask for a finished profile and a session', async () => {
      const post = await newPost();
      await as('newcomer', 'post', `/posts/${post}/comments`)
        .send({ body: 'Hi' })
        .expect(403);
      await request(app.getHttpServer())
        .get(`/posts/${post}/comments`)
        .expect(401);
    });

    it('can be deleted by their author only, not even by the post’s', async () => {
      const post = await newPost();
      const { id } = await comment('member', post, { body: 'Mine' });
      const path = `/posts/${post}/comments/${id}`;
      expect((await thread('author', post)).comments[0]!.viewerCanDelete).toBe(
        false,
      );
      await as('author', 'delete', path).expect(403);
      await as('member', 'delete', path).expect(204);
      await as('member', 'delete', path).expect(404);
      expect(await thread('author', post)).toMatchObject({
        comments: [],
        total: 0,
      });
    });

    it('keep the replies of a deleted comment, but none of its words or its author', async () => {
      const post = await newPost();
      const { id } = await comment('member', post, { body: 'regret this' });
      await comment('author', post, { body: 'A reply', parentId: id });
      await as('member', 'delete', `/posts/${post}/comments/${id}`).expect(204);
      const { comments, total } = await thread('outsider', post);
      expect(comments).toMatchObject([
        { isDeleted: true, author: null, body: '', viewerCanDelete: false },
      ]);
      expect(comments[0]!.replies.map((r) => r.body)).toEqual(['A reply']);
      expect(total).toBe(1);
      await as('author', 'post', `/posts/${post}/comments`)
        .send({ body: 'Late', parentId: id })
        .expect(404);
    });

    it('are paged newest first without skipping or repeating, even at one instant', async () => {
      const post = await newPost();
      const createdAt = new Date();
      const all = await prisma.postComment.createManyAndReturn({
        data: Array.from({ length: COMMENTS_PAGE_SIZE + 3 }, () => ({
          postId: post,
          userId: ids.member!,
          body: 'x',
          createdAt,
        })),
        select: { id: true },
      });
      const first = await thread('author', post);
      const second = await thread('author', post, first.nextCursor!);
      expect(first.comments).toHaveLength(COMMENTS_PAGE_SIZE);
      expect(second.nextCursor).toBeNull();
      expect([...first.comments, ...second.comments].map((c) => c.id)).toEqual(
        all
          .map((c) => c.id)
          .sort()
          .reverse(),
      );
    });
  });

  describe('reactions', () => {
    it('count per type, change, and undo', async () => {
      const post = await newPost();
      await react('author', post, 'LIKE');
      expect(await react('member', post, 'LIKE')).toEqual({
        reactions: { like: 2, congratulate: 0 },
        viewerReaction: 'LIKE',
      });
      expect(await react('member', post, 'CONGRATULATE')).toEqual({
        reactions: { like: 1, congratulate: 1 },
        viewerReaction: 'CONGRATULATE',
      });
      const undone = await as('member', 'delete', `/posts/${post}/reaction`);
      expect(undone.body).toEqual({
        reactions: { like: 1, congratulate: 0 },
        viewerReaction: null,
      });
      expect(await open('author', post)).toMatchObject({
        reactions: { like: 1, congratulate: 0 },
        viewerReaction: 'LIKE',
      });
      await as('member', 'put', `/posts/${post}/reaction`)
        .send({ type: 'ANGRY' })
        .expect(400);
    });

    it('count once when several requests arrive together', async () => {
      const post = await newPost();
      await Promise.all(
        ['LIKE', 'LIKE', 'CONGRATULATE', 'LIKE', 'CONGRATULATE'].map((type) =>
          react('member', post, type),
        ),
      );
      const { reactions } = await open('author', post);
      expect(reactions.like + reactions.congratulate).toBe(1);
    });
  });

  describe('saved posts', () => {
    it('are listed newest saved first, saving twice changes nothing, and only for their owner', async () => {
      const [first, second] = [await newPost(), await newPost()];
      for (const post of [second, first, second]) {
        await as('member', 'put', `/posts/${post}/save`).expect(204);
      }
      expect(await savedIds('member')).toEqual([first, second]);
      expect((await open('member', first)).viewerHasSaved).toBe(true);
      expect((await open('author', first)).viewerHasSaved).toBe(false);
      expect(await savedIds('author')).toEqual([]);
      await as('member', 'delete', `/posts/${first}/save`).expect(204);
      await as('member', 'delete', `/posts/${first}/save`).expect(204);
      expect(await savedIds('member')).toEqual([second]);
    });

    it('are paged without skipping or repeating', async () => {
      const savedAt = new Date();
      const posts: string[] = [];
      for (let i = 0; i < SAVED_PAGE_SIZE + 2; i++) posts.push(await newPost());
      await prisma.savedPost.createMany({
        data: posts.map((postId) => ({
          userId: ids.outsider!,
          postId,
          savedAt,
        })),
      });
      const first = await saved('outsider');
      const second = await saved('outsider', first.nextCursor!);
      expect(second.nextCursor).toBeNull();
      expect([...first.posts, ...second.posts].map((p) => p.id)).toEqual(
        [...posts].sort().reverse(),
      );
    });

    it('lose a club’s post when its reader leaves the club, who can still unsave it', async () => {
      const post = await newPost(true);
      await as('saver', 'put', `/posts/${post}/save`).expect(204);
      expect(await savedIds('saver')).toEqual([post]);
      const key = { workspaceId: ids.club!, userId: ids.saver! };
      await prisma.membership.delete({ where: { workspaceId_userId: key } });
      expect(await savedIds('saver')).toEqual([]);
      await as('saver', 'delete', `/posts/${post}/save`).expect(204);
      await prisma.membership.create({ data: { ...key, role: 'MEMBER' } });
      expect(await savedIds('saver')).toEqual([]);
    });
  });

  it('closes the discussion to an author who left the club, but not their post', async () => {
    const post = await newPost(true);
    const { id } = await comment('member', post, { body: 'Members only' });
    const key = { workspaceId: ids.club!, userId: ids.author! };
    await prisma.membership.delete({ where: { workspaceId_userId: key } });
    try {
      expect(await open('author', post)).toMatchObject({
        viewerCanDelete: true,
        commentCount: 0,
      });
      await as('author', 'get', `/posts/${post}/comments`).expect(404);
      await as('author', 'post', `/posts/${post}/comments`)
        .send({ body: 'Still here', parentId: id })
        .expect(404);
      await as('author', 'put', `/posts/${post}/reaction`)
        .send({ type: 'LIKE' })
        .expect(404);
      await as('author', 'put', `/posts/${post}/save`).expect(404);
      await as('author', 'delete', `/posts/${post}`).expect(204);
    } finally {
      await prisma.membership.create({ data: { ...key, role: 'MEMBER' } });
    }
  });

  it('answers 404 to a non-member on every route of a club post, as for no post at all', async () => {
    const post = await newPost(true);
    const { id } = await comment('member', post, { body: 'Members only' });
    await react('member', post, 'LIKE');
    for (const target of [post, randomUUID()]) {
      const attempts: [Method, string, object?][] = [
        ['get', 'comments'],
        ['post', 'comments', { body: 'Hello' }],
        ['delete', `comments/${id}`],
        ['put', 'reaction', { type: 'LIKE' }],
        ['delete', 'reaction'],
        ['put', 'save'],
      ];
      for (const [method, path, body] of attempts) {
        const res = await as('outsider', method, `/posts/${target}/${path}`)
          .send(body)
          .expect(404);
        expect((res.body as { message: string }).message).toBe(
          'Post not found.',
        );
      }
    }
    expect(await open('author', post)).toMatchObject({
      commentCount: 1,
      reactions: { like: 1, congratulate: 0 },
    });
  });
});
