import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import {
  postCategorySchema,
  postFeedResponseSchema,
  postResponseSchema,
  type PostFeedResponse,
  type PostResponse,
} from '@repo/contracts';
import type { PrismaClient } from '@repo/db';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { FEED_PAGE_SIZE } from '../src/posts/feed-query';
import { ownerPrisma } from './owner-prisma';

// Posts and the feed through the real API and Postgres (task-41): who reads
// what, posting as an institution, the cursor, the filters and the database's
// own checks. Each test filters to this run's people, so other rows in the
// database do not matter.
jest.setTimeout(30_000);

describe('Posts and the feed (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient; // the owner: fixtures
  const run = randomUUID().slice(0, 8);
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};

  const person = async (label: string, onboardedAt: Date | null) => {
    const user = await prisma.user.create({
      data: {
        email: `${label}-${run}@posts-test.example`,
        name: label,
        onboardedAt,
      },
    });
    ids[label] = user.id;
    const session = await app.get(SessionService).createSession(user.id);
    cookies[label] = `${SESSION_COOKIE_NAME}=${session}`;
  };
  const club = async (label: string, members: string[]) => {
    const workspace = await prisma.workspace.create({
      data: {
        slug: `posts-${run}-${label.toLowerCase()}`,
        name: `Club ${label}`,
        kind: 'CLUB',
        joinPolicy: 'APPROVAL_REQUIRED',
      },
    });
    ids[label] = workspace.id;
    await prisma.membership.createMany({
      data: members.map((who) => ({
        workspaceId: workspace.id,
        userId: ids[who]!,
        role: 'MEMBER' as const,
      })),
    });
  };
  /** A post written straight to the table, to choose its time. */
  const stored = async (
    author: string,
    data: {
      workspace?: string;
      category?: string;
      createdAt?: Date;
      body?: string;
    } = {},
  ) =>
    (
      await prisma.post.create({
        data: {
          authorUserId: ids[author]!,
          category: data.category ?? 'DISCUSSION',
          visibility: data.workspace ? 'WORKSPACE' : 'PUBLIC',
          workspaceId: data.workspace ? ids[data.workspace]! : null,
          body: data.body ?? 'Stored',
          createdAt: data.createdAt ?? new Date(),
        },
      })
    ).id;

  const as = (who: string, method: 'get' | 'post' | 'delete', path: string) =>
    request(app.getHttpServer())[method](path).set('Cookie', cookies[who]!);
  const publish = async (who: string, body: object) =>
    postResponseSchema.parse(
      (await as(who, 'post', '/posts').send(body).expect(201)).body,
    );
  const feed = async (who: string, query: Record<string, string> = {}) =>
    postFeedResponseSchema.parse(
      (
        await as(
          who,
          'get',
          `/posts?${new URLSearchParams(query).toString()}`,
        ).expect(200)
      ).body,
    );
  const idsOf = (page: PostFeedResponse) => page.posts.map((p) => p.id);
  const publicPost = (body = 'Hello') => ({
    visibility: 'PUBLIC',
    category: 'ANNOUNCEMENT',
    body,
  });
  const clubPost = (workspace: string, body = 'For the club') => ({
    visibility: 'WORKSPACE',
    category: 'EVENT',
    workspaceId: ids[workspace],
    body,
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = ownerPrisma();

    for (const label of [
      'author',
      'member',
      'outsider',
      'admin',
      'coadmin',
      'deanery',
      'pager',
      'filtered',
      'moderator',
    ]) {
      await person(label, new Date());
    }
    await person('newcomer', null);
    await club('clubA', ['author', 'member', 'pager', 'filtered', 'moderator']);
    await club('clubB', ['outsider']);
    await prisma.membership.update({
      where: {
        workspaceId_userId: { workspaceId: ids.clubA!, userId: ids.moderator! },
      },
      data: { role: 'MODERATOR' },
    });

    const organization = async (label: string, status: 'ACTIVE' | 'PENDING') =>
      (
        await prisma.organization.create({
          data: {
            name: `Institute ${label} ${run}`,
            shortName: `I${label}`,
            kind: 'UNIVERSITY',
            status,
          },
        })
      ).id;
    ids.institute = await organization('A', 'ACTIVE');
    ids.pendingInstitute = await organization('P', 'PENDING');
    const unit = await prisma.organizationUnit.create({
      data: {
        organizationId: ids.institute,
        kind: 'FACULTY',
        name: `Faculty ${run}`,
      },
    });
    await prisma.organizationAdmin.createMany({
      data: [
        { organizationId: ids.institute, userId: ids.admin! },
        { organizationId: ids.institute, userId: ids.coadmin! },
        {
          organizationId: ids.institute,
          userId: ids.deanery!,
          unitId: unit.id,
        },
        { organizationId: ids.pendingInstitute, userId: ids.admin! },
      ],
    });
    await prisma.affiliation.create({
      data: { userId: ids.filtered!, organizationId: ids.institute },
    });
  });

  afterAll(async () => {
    const organizations = [ids.institute!, ids.pendingInstitute!];
    await prisma.post.deleteMany({
      where: { authorOrganizationId: { in: organizations } },
    });
    await prisma.auditLog.deleteMany({ where: { actorId: ids.admin } });
    await prisma.auditLog.deleteMany({ where: { actorId: ids.coadmin } });
    await prisma.auditLog.deleteMany({ where: { actorId: ids.moderator } });
    await prisma.workspace.deleteMany({
      where: { slug: { startsWith: `posts-${run}-` } },
    });
    // An institution cannot lose its last admin or its units while it exists,
    // so what hangs off it goes in one transaction with it
    await prisma.$transaction([
      prisma.affiliation.deleteMany({
        where: { organizationId: { in: organizations } },
      }),
      prisma.organizationAdmin.deleteMany({
        where: { organizationId: { in: organizations } },
      }),
      prisma.organizationUnit.deleteMany({
        where: { organizationId: { in: organizations } },
      }),
      prisma.organization.deleteMany({ where: { id: { in: organizations } } }),
    ]);
    await prisma.user.deleteMany({
      where: { email: { endsWith: `-${run}@posts-test.example` } },
    });
    await prisma.$disconnect();
    await app.close();
  });

  describe('writing', () => {
    it('takes every category and shows the author', async () => {
      for (const category of postCategorySchema.options) {
        const post = await publish('author', { ...publicPost(), category });
        expect(post).toMatchObject({
          category,
          visibility: 'PUBLIC',
          workspace: null,
          author: { kind: 'USER', id: ids.author, name: 'author' },
          viewerCanDelete: true,
        });
      }
    });

    it('refuses an unknown category, an empty or too long body, and a NUL', async () => {
      for (const wrong of [
        { ...publicPost(), category: 'ADVERT' },
        publicPost('   '),
        publicPost('x'.repeat(3001)),
        publicPost('a\0b'),
      ]) {
        await as('author', 'post', '/posts').send(wrong).expect(400);
      }
    });

    it('refuses a club post without its club, and a public post that names one', async () => {
      const { workspaceId, ...withoutClub } = clubPost('clubA');
      await as('author', 'post', '/posts').send(withoutClub).expect(400);
      await as('author', 'post', '/posts')
        .send({ ...publicPost(), workspaceId })
        .expect(400);
    });

    it('answers 404 to posting in a club you are not in, as for one that does not exist', async () => {
      for (const workspaceId of [ids.clubB, randomUUID()]) {
        const res = await as('author', 'post', '/posts')
          .send({ ...clubPost('clubA'), workspaceId })
          .expect(404);
        expect((res.body as { message: string }).message).toBe(
          'Club not found.',
        );
      }
    });

    it('asks for a finished profile and a session', async () => {
      await as('newcomer', 'post', '/posts').send(publicPost()).expect(403);
      await request(app.getHttpServer())
        .post('/posts')
        .send(publicPost())
        .expect(401);
      await request(app.getHttpServer()).get('/posts').expect(401);
    });
  });

  describe('a club post', () => {
    let post: PostResponse;
    beforeAll(async () => {
      post = await publish('author', clubPost('clubA', `secret ${run}`));
    });

    it('is shown to the club’s members with the club’s name', async () => {
      const res = await as('member', 'get', `/posts/${post.id}`).expect(200);
      expect(res.body).toMatchObject({
        visibility: 'WORKSPACE',
        workspace: { id: ids.clubA, name: 'Club clubA' },
        viewerCanDelete: false,
      });
      const mine = await feed('member', { authorId: ids.author! });
      expect(idsOf(mine)).toContain(post.id);
    });

    it('is a 404 to anyone else, the same as a post that does not exist', async () => {
      const [hidden, missing] = await Promise.all(
        [post.id, randomUUID()].map((id) =>
          as('outsider', 'get', `/posts/${id}`).expect(404),
        ),
      );
      const message = (res: request.Response) =>
        (res.body as { message: string }).message;
      expect(message(hidden!)).toBe(message(missing!));
      await as('outsider', 'delete', `/posts/${post.id}`).expect(404);
    });

    it('is in no outsider’s feed, whatever the filters', async () => {
      const queries: Record<string, string>[] = [
        { authorId: ids.author! },
        { authorId: ids.author!, visibility: 'WORKSPACE' },
        { workspaceId: ids.clubA! },
        { authorId: ids.author!, category: 'EVENT' },
      ];
      for (const query of queries) {
        expect(JSON.stringify(await feed('outsider', query))).not.toContain(
          `secret ${run}`,
        );
      }
    });

    it('disappears for a member who leaves the club', async () => {
      const key = { workspaceId: ids.clubA!, userId: ids.member! };
      await prisma.membership.delete({ where: { workspaceId_userId: key } });
      await as('member', 'get', `/posts/${post.id}`).expect(404);
      await as('member', 'delete', `/posts/${post.id}`).expect(404);
      await prisma.membership.create({ data: { ...key, role: 'MEMBER' } });
      await as('member', 'get', `/posts/${post.id}`).expect(200);
    });

    it('stays its author’s after they leave: out of their feed, but they can open and delete it', async () => {
      const own = await publish('author', clubPost('clubA', `mine ${run}`));
      const key = { workspaceId: ids.clubA!, userId: ids.author! };
      await prisma.membership.delete({ where: { workspaceId_userId: key } });
      try {
        expect(
          idsOf(await feed('author', { authorId: ids.author! })),
        ).not.toContain(own.id);
        const res = await as('author', 'get', `/posts/${own.id}`).expect(200);
        expect((res.body as PostResponse).viewerCanDelete).toBe(true);
        await as('author', 'delete', `/posts/${own.id}`).expect(204);
        expect(await prisma.post.count({ where: { id: own.id } })).toBe(0);
      } finally {
        await prisma.membership.create({ data: { ...key, role: 'MEMBER' } });
      }
    });

    it('can be deleted by the club’s moderators, who are logged, and by no other member', async () => {
      const other = await publish(
        'author',
        clubPost('clubA', `moderated ${run}`),
      );
      const open = async (who: string) =>
        (await as(who, 'get', `/posts/${other.id}`).expect(200))
          .body as PostResponse;
      expect((await open('member')).viewerCanDelete).toBe(false);
      await as('member', 'delete', `/posts/${other.id}`).expect(403);
      expect((await open('moderator')).viewerCanDelete).toBe(true);
      await as('moderator', 'delete', `/posts/${other.id}`).expect(204);
      await as('author', 'get', `/posts/${other.id}`).expect(404);
      const entry = await prisma.auditLog.findFirst({
        where: { actorId: ids.moderator, action: 'CLUB_POST_DELETED' },
      });
      expect(entry).toMatchObject({
        workspaceId: ids.clubA,
        detail: { postId: other.id, authorId: ids.author },
      });
    });

    it('gives a moderator no power over public posts or other clubs', async () => {
      const open = await publish('author', publicPost(`public ${run}`));
      await as('moderator', 'delete', `/posts/${open.id}`).expect(403);
      const elsewhere = await stored('outsider', { workspace: 'clubB' });
      await as('moderator', 'delete', `/posts/${elsewhere}`).expect(404);
      expect(await prisma.post.count({ where: { id: elsewhere } })).toBe(1);
    });
  });

  describe('posting as an institution', () => {
    const asInstitute = (organizationId = ids.institute) => ({
      ...publicPost('From the institute'),
      organizationId,
    });

    it('shows the institution, not the admin, and records who posted', async () => {
      const post = await publish('admin', asInstitute());
      expect(post.author).toEqual({
        kind: 'ORGANIZATION',
        id: ids.institute,
        name: `Institute A ${run}`,
        shortName: 'IA',
      });
      expect(JSON.stringify(post)).not.toContain(ids.admin);
      const entry = await prisma.auditLog.findFirst({
        where: { actorId: ids.admin, action: 'ORGANIZATION_POST_CREATED' },
      });
      expect(entry?.detail).toEqual({
        postId: post.id,
        organizationId: ids.institute,
      });
    });

    it('is refused to anyone else, a unit’s admin included, and for an institution not approved yet', async () => {
      for (const who of ['author', 'deanery']) {
        await as(who, 'post', '/posts').send(asInstitute()).expect(403);
      }
      await as('admin', 'post', '/posts')
        .send(asInstitute(ids.pendingInstitute))
        .expect(403);
    });

    it('is public only', async () => {
      await as('admin', 'post', '/posts')
        .send({ ...clubPost('clubA'), organizationId: ids.institute })
        .expect(400);
    });

    it('can be deleted by another admin of the institution, and by nobody else', async () => {
      const post = await publish('admin', asInstitute());
      const open = async (who: string) =>
        (await as(who, 'get', `/posts/${post.id}`).expect(200))
          .body as PostResponse;
      expect((await open('author')).viewerCanDelete).toBe(false);
      await as('author', 'delete', `/posts/${post.id}`).expect(403);
      await as('deanery', 'delete', `/posts/${post.id}`).expect(403);
      expect((await open('coadmin')).viewerCanDelete).toBe(true);
      await as('coadmin', 'delete', `/posts/${post.id}`).expect(204);
      await as('admin', 'get', `/posts/${post.id}`).expect(404);
      expect(
        await prisma.auditLog.count({
          where: { actorId: ids.coadmin, action: 'ORGANIZATION_POST_DELETED' },
        }),
      ).toBe(1);
    });
  });

  it('lets only its author delete a person’s post', async () => {
    const post = await publish('author', publicPost());
    await as('member', 'delete', `/posts/${post.id}`).expect(403);
    await as('author', 'delete', `/posts/${post.id}`).expect(204);
    await as('author', 'delete', `/posts/${post.id}`).expect(404);
  });

  describe('paging', () => {
    it('walks public and club posts newest first, without skipping or repeating, even at one instant', async () => {
      const at = new Date(Date.now() - 60 * 60 * 1000);
      const all: string[] = [];
      for (let i = 0; i < FEED_PAGE_SIZE + 5; i++) {
        all.push(
          await stored('pager', {
            workspace: i % 2 ? 'clubA' : undefined,
            createdAt: at, // the same moment: only the id orders them
          }),
        );
      }
      const query = { authorId: ids.pager! };
      const first = await feed('member', query);
      expect(first.posts).toHaveLength(FEED_PAGE_SIZE);
      // A post that arrives between two pages does not shift the second
      await stored('pager');
      const second = await feed('member', {
        ...query,
        cursor: first.nextCursor!,
      });
      expect(second.nextCursor).toBeNull();
      expect([...idsOf(first), ...idsOf(second)]).toEqual(
        [...all].sort().reverse(),
      );
    });

    it('gives no next page when the last one is exactly full', async () => {
      await prisma.post.deleteMany({ where: { authorUserId: ids.pager } });
      for (let i = 0; i < FEED_PAGE_SIZE; i++) await stored('pager');
      const page = await feed('member', { authorId: ids.pager! });
      expect(page.posts).toHaveLength(FEED_PAGE_SIZE);
      expect(page.nextCursor).toBeNull();
    });

    it('refuses a made-up cursor', async () => {
      await as('member', 'get', '/posts?cursor=bm90LWEtY3Vyc29y').expect(400);
    });
  });

  describe('filters', () => {
    const DAY = 24 * 60 * 60 * 1000;
    let recent: string;
    let club: string;
    let old: string;
    let institute: string;
    beforeAll(async () => {
      recent = await stored('filtered', { category: 'OPENING' });
      club = await stored('filtered', { workspace: 'clubA' });
      old = await stored('filtered', {
        createdAt: new Date(Date.now() - 10 * DAY),
      });
      institute = (
        await publish('admin', {
          ...publicPost(),
          organizationId: ids.institute,
        })
      ).id;
    });
    const found = async (query: Record<string, string>) =>
      idsOf(await feed('member', { authorId: ids.filtered!, ...query })).sort();

    it('narrow by author, category, visibility, club and date', async () => {
      expect(await found({})).toEqual([recent, club, old].sort());
      expect(await found({ category: 'OPENING' })).toEqual([recent]);
      expect(await found({ visibility: 'PUBLIC' })).toEqual(
        [recent, old].sort(),
      );
      expect(await found({ visibility: 'WORKSPACE' })).toEqual([club]);
      expect(await found({ workspaceId: ids.clubA! })).toEqual([club]);
      expect(await found({ since: 'week' })).toEqual([recent, club].sort());
      expect(await found({ since: 'month' })).toEqual(
        [recent, club, old].sort(),
      );
      expect(
        await found({ category: 'OPENING', workspaceId: ids.clubA! }),
      ).toEqual([]);
    });

    it('find an institution’s own posts and those of its people', async () => {
      const page = idsOf(
        await feed('member', { organizationId: ids.institute! }),
      );
      expect(page).toEqual(
        expect.arrayContaining([recent, club, old, institute]),
      );
      const posts = (await feed('member', { organizationId: ids.institute! }))
        .posts;
      expect(posts.some((p) => p.author.id === ids.pager)).toBe(false);
    });

    it('refuse an unknown value', async () => {
      for (const query of ['category=ADVERT', 'since=year', 'authorId=1']) {
        await as('member', 'get', `/posts?${query}`).expect(400);
      }
    });
  });

  it('is checked by the database too, whatever the code does', async () => {
    const row = (data: object) =>
      prisma.post.create({
        data: {
          category: 'DISCUSSION',
          visibility: 'PUBLIC',
          body: 'x',
          authorUserId: ids.author,
          ...data,
        },
      });
    await expect(row({ authorOrganizationId: ids.institute })).rejects.toThrow(
      /post_one_author_check/,
    );
    await expect(row({ authorUserId: null })).rejects.toThrow(
      /post_one_author_check/,
    );
    await expect(row({ visibility: 'WORKSPACE' })).rejects.toThrow(
      /post_workspace_visibility_check/,
    );
    await expect(row({ workspaceId: ids.clubA })).rejects.toThrow(
      /post_workspace_visibility_check/,
    );
    await expect(row({ category: 'ADVERT' })).rejects.toThrow(
      /post_category_check/,
    );
    await expect(row({ body: '' })).rejects.toThrow(/post_body_check/);
  });
});
