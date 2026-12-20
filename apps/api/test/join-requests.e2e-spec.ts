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

// Joining a club through the real API and Postgres (task-13): an open club,
// a club that approves, cancelling, the admin's decision, who may decide, and
// the database rule of one waiting request per person and club.
describe('Join requests (e2e)', () => {
  let app: INestApplication<App>;
  // Fixtures write as the owner: the app under test is bound by row-level
  // security as cedar_app (task-26, test/owner-prisma.ts)
  let prisma: PrismaClient;
  const run = `j${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};

  const person = async (label: string, onboarded = true) => {
    const u = await prisma.user.create({
      data: {
        email: `${label}-${run}@joins-test.example`,
        name: label,
        onboardedAt: onboarded ? new Date() : null,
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
      delete: (path: string) => request(server).delete(path).set('Cookie', c),
    };
  };
  const create = async (who: string, name: string, joinPolicy: string) =>
    (
      await as(who)
        .post('/clubs')
        .send({ name: `${name} ${run}`, joinPolicy })
    ).body as ClubDetailResponse;
  const club = async (who: string, slug: string) =>
    (await as(who).get(`/clubs/${slug}`).expect(200))
      .body as ClubDetailResponse;
  const members = async (who: string, workspaceId: string) =>
    (await as(who).get(`/workspaces/${workspaceId}/members`).expect(200))
      .body as MemberListResponse;
  const requestOf = async (workspaceId: string, who: string) =>
    (await members('admin', workspaceId)).joinRequests.find(
      (r) => r.user.id === ids[who],
    );

  let open: ClubDetailResponse;
  let approval: ClubDetailResponse;
  let other: ClubDetailResponse;
  let invite: ClubDetailResponse;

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
      'member',
      'outsider',
      'opener',
      'asker',
      'canceller',
      'approved',
      'rejected',
      'unique',
    ]) {
      await person(label);
    }
    await person('newcomer', false);

    open = await create('admin', 'Open', 'OPEN');
    approval = await create('admin', 'Approval', 'APPROVAL_REQUIRED');
    invite = await create('admin', 'Invite', 'INVITE_ONLY');
    other = await create('admin2', 'Other', 'APPROVAL_REQUIRED');
    await prisma.membership.create({
      data: { workspaceId: approval.id, userId: ids.member!, role: 'MEMBER' },
    });
  });

  afterAll(async () => {
    const users = Object.values(ids);
    await prisma.workspace.deleteMany({ where: { founderId: { in: users } } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.$disconnect();
    await app.close();
  });

  describe('an open club', () => {
    it('makes the visitor a member, once', async () => {
      const joined = (
        await as('opener').post(`/clubs/${open.slug}/join`).send({}).expect(200)
      ).body as ClubDetailResponse;
      expect(joined).toMatchObject({
        myRole: 'MEMBER',
        hasPendingJoinRequest: false,
        memberCount: open.memberCount + 1,
      });

      await as('opener').post(`/clubs/${open.slug}/join`).send({}).expect(409);
    });
  });

  describe('a club that approves', () => {
    it('files one request with the message, which only admins see', async () => {
      const asked = (
        await as('asker')
          .post(`/clubs/${approval.slug}/join`)
          .send({ message: '  I read your papers  ' })
          .expect(200)
      ).body as ClubDetailResponse;
      expect(asked).toMatchObject({
        myRole: null,
        hasPendingJoinRequest: true,
      });

      await as('asker')
        .post(`/clubs/${approval.slug}/join`)
        .send({})
        .expect(409);

      const seen = await requestOf(approval.id, 'asker');
      expect(seen).toMatchObject({
        message: 'I read your papers',
        verifiedAchievementCount: 0,
        mutualConnectionCount: 0,
        user: { id: ids.asker, name: 'asker' },
      });
      expect((await members('member', approval.id)).joinRequests).toEqual([]);
    });

    it('lets the person cancel, and ask again', async () => {
      const path = `/clubs/${approval.slug}/join`;
      await as('canceller').post(path).send({}).expect(200);

      const cancelled = (await as('canceller').delete(path).expect(200))
        .body as ClubDetailResponse;
      expect(cancelled).toMatchObject({
        myRole: null,
        hasPendingJoinRequest: false,
      });
      await as('canceller').delete(path).expect(404);
      await as('canceller').post(path).send({}).expect(200);
    });

    it('adds an approved person as a member and closes the request', async () => {
      await as('approved')
        .post(`/clubs/${approval.slug}/join`)
        .send({})
        .expect(200);
      const waiting = await requestOf(approval.id, 'approved');
      const path = `/workspaces/${approval.id}/join-requests/${waiting?.id}`;

      const list = (
        await as('admin').patch(path).send({ decision: 'APPROVE' }).expect(200)
      ).body as MemberListResponse;
      expect(list.members.find((m) => m.user.id === ids.approved)?.role).toBe(
        'MEMBER',
      );
      expect(list.joinRequests.map((r) => r.id)).not.toContain(waiting?.id);
      expect((await club('approved', approval.slug)).myRole).toBe('MEMBER');

      await as('admin').patch(path).send({ decision: 'APPROVE' }).expect(404);
    });

    it('turns a rejected person away, who may then ask again', async () => {
      const path = `/clubs/${approval.slug}/join`;
      await as('rejected').post(path).send({}).expect(200);
      const waiting = await requestOf(approval.id, 'rejected');

      const list = (
        await as('admin')
          .patch(`/workspaces/${approval.id}/join-requests/${waiting?.id}`)
          .send({ decision: 'REJECT' })
          .expect(200)
      ).body as MemberListResponse;
      expect(list.members.map((m) => m.user.id)).not.toContain(ids.rejected);
      expect(list.joinRequests.map((r) => r.id)).not.toContain(waiting?.id);

      await as('rejected').post(path).send({}).expect(200);
      expect(
        (await club('rejected', approval.slug)).hasPendingJoinRequest,
      ).toBe(true);
    });
  });

  describe('who may decide', () => {
    let waitingId: string;
    let otherWaitingId: string;

    beforeAll(async () => {
      await as('outsider')
        .post(`/clubs/${approval.slug}/join`)
        .send({})
        .expect(200);
      await as('outsider')
        .post(`/clubs/${other.slug}/join`)
        .send({})
        .expect(200);
      waitingId = (await requestOf(approval.id, 'outsider'))?.id as string;
      otherWaitingId = (await members('admin2', other.id)).joinRequests.find(
        (r) => r.user.id === ids.outsider,
      )?.id as string;
    });

    it('answers a member 403 and a non-member 404', async () => {
      const path = `/workspaces/${approval.id}/join-requests/${waitingId}`;
      await as('member').patch(path).send({ decision: 'APPROVE' }).expect(403);
      await as('opener').patch(path).send({ decision: 'APPROVE' }).expect(404);
      expect(await requestOf(approval.id, 'outsider')).toBeDefined();
    });

    it("does not find another club's request on this club's route", async () => {
      await as('admin')
        .patch(`/workspaces/${approval.id}/join-requests/${otherWaitingId}`)
        .send({ decision: 'APPROVE' })
        .expect(404);
      expect((await members('admin2', other.id)).joinRequests).toHaveLength(1);
    });
  });

  describe('refusals', () => {
    it('answers 403 for an invite only club', async () => {
      await as('outsider')
        .post(`/clubs/${invite.slug}/join`)
        .send({})
        .expect(403);
    });

    it('answers 404 for an unknown club', async () => {
      await as('outsider')
        .post(`/clubs/nobody-${run}/join`)
        .send({})
        .expect(404);
    });

    it('answers 403 for a profile that is not finished', async () => {
      await as('newcomer')
        .post(`/clubs/${open.slug}/join`)
        .send({})
        .expect(403);
    });
  });

  describe('the database', () => {
    it('refuses a second waiting request for the same person and club', async () => {
      await as('unique')
        .post(`/clubs/${approval.slug}/join`)
        .send({})
        .expect(200);

      await expect(
        prisma.joinRequest.create({
          data: {
            workspaceId: approval.id,
            userId: ids.unique!,
            status: 'PENDING',
          },
        }),
      ).rejects.toMatchObject({ code: 'P2002' });
    });
  });
});
