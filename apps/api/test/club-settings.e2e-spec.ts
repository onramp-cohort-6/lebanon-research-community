import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  ClubDetailResponse,
  InvitationListResponse,
  MemberListResponse,
} from '@repo/contracts';
import type { PrismaClient } from '@repo/db';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { MailService } from '../src/mail/mail.service';
import { ownerPrisma } from './owner-prisma';

// An admin edits a club's settings through the real API and Postgres (task-49)
describe('Club settings (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient;
  const run = `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};
  const tokens: string[] = [];

  const as = (who: string) => {
    const server = app.getHttpServer();
    const c = cookies[who] as string;
    return {
      get: (path: string) => request(server).get(path).set('Cookie', c),
      post: (path: string) => request(server).post(path).set('Cookie', c),
      patch: (path: string) => request(server).patch(path).set('Cookie', c),
    };
  };
  const edit = (who: string, body: object, id = club.id) =>
    as(who).patch(`/workspaces/${id}`).send(body);
  const page = async (slug = club.slug, who = 'outsider') =>
    (await as(who).get(`/clubs/${slug}`).expect(200))
      .body as ClubDetailResponse;
  const create = async (who: string, body: object) =>
    (await as(who).post('/clubs').send(body).expect(201))
      .body as ClubDetailResponse;

  let club: ClubDetailResponse;
  let other: ClubDetailResponse;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = ownerPrisma();
    jest
      .spyOn(app.get(MailService), 'enqueueInvitation')
      .mockImplementation((data) => {
        tokens.push(data.token);
        return Promise.resolve();
      });
    for (const label of [
      'admin',
      'admin2',
      'moderator',
      'member',
      'outsider',
      'asker',
      'invited',
    ]) {
      const user = await prisma.user.create({
        data: {
          email: `${label}-${run}@settings-test.example`,
          name: label,
          onboardedAt: new Date(),
        },
      });
      ids[label] = user.id;
      const session = await app.get(SessionService).createSession(user.id);
      cookies[label] = `${SESSION_COOKIE_NAME}=${session}`;
    }
  }, 60_000);

  beforeEach(async () => {
    club = await create('admin', {
      name: `Settings ${run}`,
      description: 'Weekly papers',
      cadence: 'Weekly',
      city: 'Beirut',
    });
    other = await create('admin2', { name: `Elsewhere ${run}` });
    await prisma.membership.createMany({
      data: [
        { workspaceId: club.id, userId: ids.moderator!, role: 'MODERATOR' },
        { workspaceId: club.id, userId: ids.member!, role: 'MEMBER' },
      ],
    });
  }, 20_000);

  afterAll(async () => {
    const users = Object.values(ids);
    await prisma.workspace.deleteMany({ where: { founderId: { in: users } } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await app.close();
    await prisma.$disconnect();
  });

  it('lets an admin edit every setting, and keeps the web address', async () => {
    const settings = {
      name: `Renamed ${run}`,
      description: 'Two papers a month',
      cadence: 'Every other Thursday',
      city: 'Tripoli',
      joinPolicy: 'OPEN',
    };
    const res = await edit('admin', settings).expect(200);
    expect(res.body).toMatchObject({
      ...settings,
      slug: club.slug,
      myRole: 'ADMIN',
    });
    expect(await page()).toMatchObject({ ...settings, slug: club.slug });
  });

  it('changes only the settings it names', async () => {
    await edit('admin', { cadence: 'Monthly' }).expect(200);
    expect(await page()).toMatchObject({
      name: club.name,
      description: 'Weekly papers',
      cadence: 'Monthly',
      city: 'Beirut',
      joinPolicy: 'APPROVAL_REQUIRED',
    });
  });

  it('takes a blank city as online only', async () => {
    await edit('admin', { city: ' ' }).expect(200);
    expect((await page()).city).toBeNull();
  });

  it.each([
    ['moderator', 403],
    ['member', 403],
    ['outsider', 404],
    ['admin2', 404], // an admin, but of another club
  ])('refuses a %s (%i)', async (who, status) => {
    await edit(who, { name: 'Taken over' }).expect(status);
    expect((await page()).name).toBe(club.name);
  });

  it('never touches another club', async () => {
    await edit('admin', { name: `Mine ${run}` }).expect(200);
    expect((await page(other.slug)).name).toBe(other.name);
  });

  it.each([
    ['an empty name', { name: '  ' }],
    ['a name over 120 characters', { name: 'x'.repeat(121) }],
    ['an unknown join policy', { joinPolicy: 'SECRET' }],
    ['no setting at all', {}],
    ['only a field that is not a setting', { slug: 'mine' }],
  ])('refuses %s (400)', async (_what, body) => {
    await edit('admin', body).expect(400);
    expect(await page()).toMatchObject({ name: club.name, slug: club.slug });
  });

  it.each(['OPEN', 'INVITE_ONLY'])(
    'keeps a pending request and an invitation valid after a change to %s',
    async (joinPolicy) => {
      await as('asker').post(`/clubs/${club.slug}/join`).send({}).expect(200);
      await as('admin')
        .post(`/workspaces/${club.id}/invitations`)
        .send({ by: 'USER', userId: ids.invited, role: 'MEMBER' })
        .expect(201);
      const token = tokens.at(-1);

      await edit('admin', { joinPolicy }).expect(200);

      expect((await page(club.slug, 'asker')).hasPendingJoinRequest).toBe(true);
      const invitations = (
        await as('admin').get(`/workspaces/${club.id}/invitations`).expect(200)
      ).body as InvitationListResponse;
      expect(invitations.invitations).toHaveLength(1);

      const waiting = (
        await as('admin').get(`/workspaces/${club.id}/members`).expect(200)
      ).body as MemberListResponse;
      expect(waiting.joinRequests).toHaveLength(1);
      await as('admin')
        .patch(
          `/workspaces/${club.id}/join-requests/${waiting.joinRequests[0]!.id}`,
        )
        .send({ decision: 'APPROVE' })
        .expect(200);
      await as('invited')
        .post('/invitations/accept')
        .send({ token })
        .expect(200);

      expect((await page(club.slug, 'asker')).myRole).toBe('MEMBER');
      expect((await page(club.slug, 'invited')).myRole).toBe('MEMBER');
    },
    20_000,
  );
});
