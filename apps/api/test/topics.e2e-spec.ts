import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  ClubDetailResponse,
  ClubListResponse,
  ResearcherListResponse,
  ResearcherProfileResponse,
  TopicListResponse,
  UserResponse,
} from '@repo/contracts';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { PrismaService } from '../src/database/prisma.service';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { ownerPrisma } from './owner-prisma';

// Topics through the real API and Postgres (task-25). The tree under test is
// this run's own, so it does not depend on the seed or on other suites.
describe('Topics (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const run = `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const topic = `${run}-topic`;
  const sub = (name: string) => `${run}-${name}`;
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};
  const paperIds: string[] = [];

  const person = async (label: string) => {
    const user = await prisma.user.create({
      data: {
        email: `${label}-${run}@topics-test.example`,
        name: `${label} ${run}`,
        onboardedAt: new Date(),
      },
    });
    ids[label] = user.id;
    const session = await app.get(SessionService).createSession(user.id);
    cookies[label] = `${SESSION_COOKIE_NAME}=${session}`;
  };
  const as = (who: string) => {
    const server = app.getHttpServer();
    const cookie = cookies[who] as string;
    return {
      get: (path: string) => request(server).get(path).set('Cookie', cookie),
      post: (path: string) => request(server).post(path).set('Cookie', cookie),
      patch: (path: string) =>
        request(server).patch(path).set('Cookie', cookie),
    };
  };
  const interests = (who: string, slugs: string[]) =>
    as(who)
      .patch('/me')
      .send({ name: `${who} ${run}`, interests: slugs });

  let club: ClubDetailResponse;
  let other: ClubDetailResponse;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);

    await prisma.topic.create({
      data: {
        slug: topic,
        name: `Topic ${run}`,
        position: 1000,
        subtopics: {
          create: ['a', 'b', 'c'].map((name, position) => ({
            slug: sub(name),
            name: `${name} ${run}`,
            position,
          })),
        },
      },
    });
    const subtopics = await prisma.subtopic.findMany({
      where: { slug: { in: [sub('a'), sub('b')] } },
    });
    // Two papers: one tagged twice in the topic, which counts once
    for (const [i, tags] of [subtopics, subtopics.slice(0, 1)].entries()) {
      const paper = await prisma.paper.create({
        data: {
          doi: `10.5555/${run}-${i}`,
          title: `Paper ${run}`,
          subtopics: { create: tags.map((t) => ({ subtopicId: t.id })) },
        },
      });
      paperIds.push(paper.id);
    }

    for (const who of ['admin', 'moderator', 'outsider']) await person(who);
    club = (
      await as('admin')
        .post('/clubs')
        .send({ name: `Tagged ${run}`, subtopics: [sub('b'), sub('a')] })
        .expect(201)
    ).body as ClubDetailResponse;
    other = (
      await as('outsider')
        .post('/clubs')
        .send({ name: `Untagged ${run}` })
        .expect(201)
    ).body as ClubDetailResponse;
    await ownerPrisma().membership.create({
      data: {
        workspaceId: club.id,
        userId: ids.moderator!,
        role: 'MODERATOR',
      },
    });
  });

  afterAll(async () => {
    const users = Object.values(ids);
    await ownerPrisma().workspace.deleteMany({
      where: { founderId: { in: users } },
    });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.paper.deleteMany({ where: { id: { in: paperIds } } });
    await prisma.topic.deleteMany({ where: { slug: topic } });
    await app.close();
    await ownerPrisma().$disconnect();
  });

  it('lists the tree in order, counting each paper once per topic', async () => {
    const { topics } = (await as('admin').get('/topics').expect(200))
      .body as TopicListResponse;
    expect(topics.find((t) => t.slug === topic)).toEqual({
      slug: topic,
      name: `Topic ${run}`,
      paperCount: 2,
      subtopics: ['a', 'b', 'c'].map((name) => ({
        slug: sub(name),
        name: `${name} ${run}`,
      })),
    });
  });

  it('needs a signed-in user', async () => {
    await request(app.getHttpServer()).get('/topics').expect(401);
  });

  describe('interests', () => {
    it('are replaced, returned in tree order, and shown on the profile', async () => {
      await interests('admin', [sub('c')]).expect(200);
      const me = (await interests('admin', [sub('b'), sub('a')]).expect(200))
        .body as UserResponse;
      expect(me.interests).toEqual([
        { slug: sub('a'), name: `a ${run}` },
        { slug: sub('b'), name: `b ${run}` },
      ]);

      const profile = (
        await as('outsider').get(`/researchers/${ids.admin}`).expect(200)
      ).body as ResearcherProfileResponse;
      expect(profile.fields).toEqual([`a ${run}`, `b ${run}`]);
    });

    it('refuses more than 10 and an unknown slug, keeping the old set', async () => {
      await interests('admin', [sub('a'), sub('b')]).expect(200);
      await interests(
        'admin',
        Array.from({ length: 11 }, () => sub('a')),
      ).expect(400);
      const res = await interests('admin', [sub('c'), 'nope']).expect(400);
      expect(res.body).toMatchObject({ message: 'Unknown field: nope.' });

      const me = (await as('admin').get('/auth/me').expect(200))
        .body as UserResponse;
      expect(me.interests.map((i) => i.slug)).toEqual([sub('a'), sub('b')]);
    });

    it('filter the researcher directory', async () => {
      await interests('admin', [sub('a')]).expect(200);
      await interests('moderator', [sub('c')]).expect(200);
      const found = async (slug: string) =>
        (
          (await as('admin').get(`/researchers?subtopic=${slug}`).expect(200))
            .body as ResearcherListResponse
        ).researchers.map((r) => r.id);
      expect(await found(sub('c'))).toEqual([ids.moderator]);
      expect(await found(sub('a'))).toEqual([ids.admin]);
      await as('admin').get('/researchers?subtopic=nope').expect(400);
    });
  });

  describe('club tags', () => {
    const tags = (who: string, slugs: string[]) =>
      as(who).patch(`/workspaces/${club.id}`).send({ subtopics: slugs });

    it('are set on create and filter the directory', async () => {
      expect(club.subtopics).toEqual([`a ${run}`, `b ${run}`]);
      expect(club.subtopicSlugs).toEqual([sub('a'), sub('b')]);
      expect(other.subtopics).toEqual([]);

      const list = (
        await as('outsider')
          .get(`/clubs?subtopic=${sub('a')}`)
          .expect(200)
      ).body as ClubListResponse;
      expect(list.total).toBe(1);
      expect(list.clubs.map((c) => c.id)).toEqual([club.id]);
      await as('outsider').get('/clubs?subtopic=nope').expect(400);
    });

    it('are replaced by an admin only', async () => {
      await tags('moderator', [sub('c')]).expect(403);
      await tags('outsider', [sub('c')]).expect(404);
      await tags('admin', ['nope']).expect(400);
      const updated = (await tags('admin', [sub('c')]).expect(200))
        .body as ClubDetailResponse;
      expect(updated.subtopicSlugs).toEqual([sub('c')]);
      expect(updated.name).toBe(club.name);
    });

    it('cannot be written for another club, even past the service (RLS)', async () => {
      const subtopic = await prisma.subtopic.findUniqueOrThrow({
        where: { slug: sub('a') },
      });
      // A raw scope: forWorkspace itself would refuse before the database
      const write = (workspaceId: string, userId: string) =>
        prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.workspace_id', ${workspaceId}, true), set_config('app.user_id', ${userId}, true)`;
          return tx.workspaceSubtopic.createMany({
            data: [{ workspaceId: other.id, subtopicId: subtopic.id }],
          });
        });
      // The admin of one club, and a moderator of the club in scope
      await expect(write(club.id, ids.admin!)).rejects.toThrow(
        /row-level security/i,
      );
      await expect(write(other.id, ids.moderator!)).rejects.toThrow(
        /row-level security/i,
      );
      // Nor deleted: another club's rows are not the caller's to remove
      const removed = await prisma.forUser(ids.outsider!, (tx) =>
        tx.workspaceSubtopic.deleteMany({ where: { workspaceId: club.id } }),
      );
      expect(removed.count).toBe(0);
    });
  });
});
