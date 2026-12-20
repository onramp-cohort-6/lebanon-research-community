import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type { ClubDetailResponse, MemberListResponse } from '@repo/contracts';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import type { PrismaClient } from '@repo/db';
import { ownerPrisma } from './owner-prisma';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';

// The members page through the real API and Postgres (task-15): who may
// change a role, a club that always keeps an admin (also when two admins
// demote each other at once), and undoing a fresh approval.
describe('Members (e2e)', () => {
  let app: INestApplication<App>;
  // Fixtures write as the owner: the app under test is bound by row-level
  // security as cedar_app (task-26, test/owner-prisma.ts)
  let prisma: PrismaClient;
  const run = `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};

  const person = async (label: string) => {
    const u = await prisma.user.create({
      data: {
        email: `${label}-${run}@members-test.example`.toLowerCase(),
        name: label,
        onboardedAt: new Date(),
      },
    });
    ids[label] = u.id;
    const session = await app.get(SessionService).createSession(u.id);
    cookies[label] = `${SESSION_COOKIE_NAME}=${session}`;
  };
  const as = (who: string) => {
    const server = app.getHttpServer();
    const c = cookies[who] as string;
    return {
      get: (path: string) => request(server).get(path).set('Cookie', c),
      post: (path: string) => request(server).post(path).set('Cookie', c),
      patch: (path: string) => request(server).patch(path).set('Cookie', c),
    };
  };
  const create = async (who: string, name: string) =>
    (
      await as(who)
        .post('/clubs')
        .send({ name: `${name} ${run}`, joinPolicy: 'APPROVAL_REQUIRED' })
        .expect(201)
    ).body as ClubDetailResponse;
  const club = async (who: string, slug: string) =>
    (await as(who).get(`/clubs/${slug}`).expect(200))
      .body as ClubDetailResponse;
  const members = async (who: string, workspaceId: string) =>
    (await as(who).get(`/workspaces/${workspaceId}/members`).expect(200))
      .body as MemberListResponse;
  const roleOf = async (workspaceId: string, who: string) =>
    (
      await prisma.membership.findFirst({
        where: { workspaceId, userId: ids[who] as string },
        select: { role: true },
      })
    )?.role;
  const addMember = (workspaceId: string, who: string, role: string) =>
    prisma.membership.create({
      data: { workspaceId, userId: ids[who] as string, role: role as 'MEMBER' },
    });
  const setRole = (
    who: string,
    workspaceId: string,
    target: string,
    role: string,
  ) =>
    as(who)
      .patch(`/workspaces/${workspaceId}/members/${ids[target]}`)
      .send({ role });
  // A visitor asks to join, the admin approves; returns the request id
  const approved = async (workspaceId: string, slug: string, who: string) => {
    await as(who).post(`/clubs/${slug}/join`).send({}).expect(200);
    const waiting = (await members('admin', workspaceId)).joinRequests.find(
      (r) => r.user.id === ids[who],
    );
    await as('admin')
      .patch(`/workspaces/${workspaceId}/join-requests/${waiting?.id}`)
      .send({ decision: 'APPROVE' })
      .expect(200);
    return waiting?.id as string;
  };
  const undo = (who: string, workspaceId: string, requestId: string) =>
    as(who).post(`/workspaces/${workspaceId}/join-requests/${requestId}/undo`);

  let main: ClubDetailResponse;
  let solo: ClubDetailResponse;
  let duel: ClubDetailResponse;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = ownerPrisma();
    for (const label of [
      'admin',
      'admin2',
      'moderator',
      'member',
      'promoted',
      'outsider',
      'lonely',
      'duelA',
      'duelB',
      'visitor',
      'late',
      'promotedLater',
      'visitor4',
    ]) {
      await person(label);
    }

    main = await create('admin', 'Members');
    await addMember(main.id, 'admin2', 'MEMBER');
    await addMember(main.id, 'moderator', 'MODERATOR');
    await addMember(main.id, 'member', 'MEMBER');
    await addMember(main.id, 'promoted', 'MEMBER');
    // The second admin is made by the first, through the API
    await setRole('admin', main.id, 'admin2', 'ADMIN').expect(200);

    solo = await create('lonely', 'Solo');
    duel = await create('duelA', 'Duel');
    await addMember(duel.id, 'duelB', 'ADMIN');
  });

  afterAll(async () => {
    const users = Object.values(ids);
    await prisma.workspace.deleteMany({ where: { founderId: { in: users } } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.$disconnect();
    await app.close();
  });

  describe('changing a role', () => {
    it('lets an admin make a member a moderator', async () => {
      const list = (
        await setRole('admin', main.id, 'promoted', 'MODERATOR').expect(200)
      ).body as MemberListResponse;
      expect(list.members.find((m) => m.user.id === ids.promoted)?.role).toBe(
        'MODERATOR',
      );
      expect(await roleOf(main.id, 'promoted')).toBe('MODERATOR');
    });

    it('answers a member 403, a moderator 403 and an outsider 404', async () => {
      await setRole('member', main.id, 'member', 'ADMIN').expect(403);
      await setRole('moderator', main.id, 'member', 'ADMIN').expect(403);
      await setRole('outsider', main.id, 'member', 'ADMIN').expect(404);
      expect(await roleOf(main.id, 'member')).toBe('MEMBER');
    });

    it('answers 404 for someone who is not a member, 400 for a bad role', async () => {
      await setRole('admin', main.id, 'outsider', 'MODERATOR').expect(404);
      await setRole('admin', main.id, 'member', 'OWNER').expect(400);
      expect(await roleOf(main.id, 'member')).toBe('MEMBER');
    });
  });

  describe('a club always keeps an admin', () => {
    it('refuses the only admin stepping down', async () => {
      await setRole('lonely', solo.id, 'lonely', 'MEMBER').expect(409);
      expect(await roleOf(solo.id, 'lonely')).toBe('ADMIN');
    });

    it('lets one of two admins step down', async () => {
      await setRole('admin2', main.id, 'admin2', 'MEMBER').expect(200);
      expect(await roleOf(main.id, 'admin2')).toBe('MEMBER');
    });

    it('lets only one of two admins demote each other at the same moment', async () => {
      const [first, second] = await Promise.all([
        setRole('duelA', duel.id, 'duelB', 'MEMBER'),
        setRole('duelB', duel.id, 'duelA', 'MEMBER'),
      ]);
      expect([first.status, second.status].sort()).toEqual([200, 409]);
      const admins = await prisma.membership.count({
        where: { workspaceId: duel.id, role: 'ADMIN' },
      });
      expect(admins).toBe(1);
    });
  });

  describe('undoing an approval', () => {
    it('puts the person back in the queue, once', async () => {
      const requestId = await approved(main.id, main.slug, 'visitor');

      const list = (await undo('admin', main.id, requestId).expect(200))
        .body as MemberListResponse;
      expect(list.members.map((m) => m.user.id)).not.toContain(ids.visitor);
      expect(list.joinRequests.map((r) => r.id)).toContain(requestId);
      expect(await club('visitor', main.slug)).toMatchObject({
        myRole: null,
        hasPendingJoinRequest: true,
      });

      await undo('admin', main.id, requestId).expect(404);
    });

    it('refuses once 15 minutes have passed', async () => {
      const requestId = await approved(main.id, main.slug, 'late');
      await prisma.joinRequest.update({
        where: { id: requestId },
        data: { decidedAt: new Date(Date.now() - 16 * 60_000) },
      });

      await undo('admin', main.id, requestId).expect(409);
      expect(await roleOf(main.id, 'late')).toBe('MEMBER');
    });

    it('refuses when the person has been given a role since', async () => {
      const requestId = await approved(main.id, main.slug, 'promotedLater');
      await setRole('admin', main.id, 'promotedLater', 'MODERATOR').expect(200);

      await undo('admin', main.id, requestId).expect(409);
      expect(await roleOf(main.id, 'promotedLater')).toBe('MODERATOR');
    });

    it('is for admins only', async () => {
      const requestId = await approved(main.id, main.slug, 'visitor4');

      await undo('moderator', main.id, requestId).expect(403);
      expect(await roleOf(main.id, 'visitor4')).toBe('MEMBER');
    });
  });
});
