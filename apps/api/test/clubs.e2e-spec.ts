import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  ClubCardResponse,
  ClubDetailResponse,
  ClubListResponse,
  ResearcherProfileResponse,
  WorkspaceListResponse,
  WorkspaceSummaryResponse,
} from '@repo/contracts';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { PrismaService } from '../src/database/prisma.service';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { ownerPrisma } from './owner-prisma';

const CARD_FIELDS = [
  'cadence',
  'city',
  'description',
  'id',
  'joinPolicy',
  'kind',
  'memberCount',
  'name',
  'ratingAverage',
  'ratingCount',
  'score',
  'slug',
  'subtopics',
];

// Clubs through the real API and Postgres (task-6): create, the directory,
// a club's page, my workspaces and a profile's clubs. Each run tags its clubs
// with its own id, so the directory checks ignore the seed clubs.
describe('Clubs (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const run = `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};

  const person = async (label: string, onboarded = true) => {
    const u = await prisma.user.create({
      data: {
        email: `${label}-${run}@clubs-test.example`,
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
    };
  };
  const create = async (who: string, body: object) =>
    (await as(who).post('/clubs').send(body).expect(201))
      .body as ClubDetailResponse;
  const directory = async (query: string) =>
    (await as('amal').get(`/clubs?q=${run}&${query}`).expect(200))
      .body as ClubListResponse;

  let reading: ClubDetailResponse;
  let theory: ClubDetailResponse;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    await person('amal');
    await person('bilal');
    await person('founder');
    await person('newcomer', false);

    reading = await create('amal', {
      name: `Reading ${run}`,
      description: 'Weekly papers',
      cadence: 'Weekly',
      city: 'Beirut',
      joinPolicy: 'OPEN',
    });
    theory = await create('bilal', { name: `Theory ${run}` });
    // A second member, so the member sort has something to sort
    await ownerPrisma().membership.create({
      data: { workspaceId: theory.id, userId: ids.amal!, role: 'MEMBER' },
    });
  });

  afterAll(async () => {
    const users = Object.values(ids);
    await prisma.workspace.deleteMany({ where: { founderId: { in: users } } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await app.close();
    await ownerPrisma().$disconnect();
  });

  describe('create', () => {
    it('makes the creator ADMIN of a new club', () => {
      expect(reading).toMatchObject({
        slug: `reading-${run}`,
        name: `Reading ${run}`,
        kind: 'CLUB',
        description: 'Weekly papers',
        city: 'Beirut',
        cadence: 'Weekly',
        joinPolicy: 'OPEN',
        memberCount: 1,
        founder: { id: ids.amal, name: 'amal' },
        myRole: 'ADMIN',
        rateBlockedReason: 'IS_ADMIN',
      });
    });

    it('fills the defaults: online only, join by approval', () => {
      expect(theory).toMatchObject({
        city: null,
        cadence: '',
        description: '',
        joinPolicy: 'APPROVAL_REQUIRED',
      });
    });

    it('gives a second club with the same name its own slug', async () => {
      const twin = await create('amal', { name: `Reading ${run}` });
      expect(twin.slug).toMatch(new RegExp(`^reading-${run}-[a-f0-9]{6}$`));
    });

    it('refuses an empty name', async () => {
      await as('amal').post('/clubs').send({ name: '   ' }).expect(400);
    });

    it('refuses an account that has not finished its profile', async () => {
      await as('newcomer').post('/clubs').send({ name: 'Mine' }).expect(403);
    });
  });

  describe('directory', () => {
    it('returns the card fields only', async () => {
      const { clubs, total } = await directory('');
      expect(total).toBeGreaterThanOrEqual(2);
      for (const card of clubs) {
        expect(Object.keys(card).sort()).toEqual(CARD_FIELDS);
      }
    });

    it('searches the name', async () => {
      const { clubs } = await directory('');
      expect(clubs.map((c) => c.slug)).toEqual(
        expect.arrayContaining([reading.slug, theory.slug]),
      );
    });

    it('filters by join policy', async () => {
      const { clubs } = await directory('joinPolicy=APPROVAL_REQUIRED');
      const slugs = clubs.map((c: ClubCardResponse) => c.slug);
      expect(slugs).toContain(theory.slug);
      expect(slugs).not.toContain(reading.slug); // OPEN
      expect(new Set(clubs.map((c) => c.joinPolicy))).toEqual(
        new Set(['APPROVAL_REQUIRED']),
      );
    });

    it('lists only clubs the caller is not in and could join', async () => {
      const joinable = async (who: string) =>
        (
          (await as(who).get(`/clubs?q=${run}&joinable=true`).expect(200))
            .body as ClubListResponse
        ).clubs.map((c) => c.slug);
      const invite = await create('founder', {
        name: `Invite ${run}`,
        joinPolicy: 'INVITE_ONLY',
      });
      // amal is in both others, bilal only in Theory; neither sees Invite
      const amals = await joinable('amal');
      expect(amals).not.toContain(reading.slug);
      expect(amals).not.toContain(theory.slug);
      const bilals = await joinable('bilal');
      expect(bilals).toContain(reading.slug);
      expect(bilals).not.toContain(theory.slug);
      expect(bilals).not.toContain(invite.slug);
      await prisma.workspace.delete({ where: { id: invite.id } });
    });

    it('sorts by member count', async () => {
      const { clubs } = await directory('sort=members');
      expect(clubs[0]).toMatchObject({ slug: theory.slug, memberCount: 2 });
    });

    it('has no club for a subtopic until topics exist (task-25)', async () => {
      expect(await directory('subtopic=nlp')).toMatchObject({
        clubs: [],
        total: 0,
      });
    });

    it('refuses a limit over 50', async () => {
      await as('amal').get('/clubs?limit=51').expect(400);
    });
  });

  describe('club page', () => {
    it('shows a non-member the card and that they cannot rate', async () => {
      const res = await as('bilal').get(`/clubs/${reading.slug}`).expect(200);
      expect(res.body as ClubDetailResponse).toMatchObject({
        id: reading.id,
        myRole: null,
        hasPendingJoinRequest: false,
        rateBlockedReason: 'NOT_MEMBER',
      });
    });

    it('shows a member their role', async () => {
      const res = await as('amal').get(`/clubs/${theory.slug}`).expect(200);
      expect(res.body as ClubDetailResponse).toMatchObject({
        myRole: 'MEMBER',
        rateBlockedReason: null,
      });
    });

    it('answers 404 for an unknown slug', async () => {
      await as('amal').get(`/clubs/no-such-club-${run}`).expect(404);
    });
  });

  describe('my workspaces', () => {
    it('lists my clubs with my role in each', async () => {
      const res = await as('amal').get('/workspaces/mine').expect(200);
      const mine = (res.body as WorkspaceListResponse).workspaces.filter((w) =>
        w.name.includes(run),
      );
      expect(mine).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: reading.id, role: 'ADMIN' }),
          expect.objectContaining({ id: theory.id, role: 'MEMBER' }),
        ]),
      );
    });

    it('opens a club I created behind the workspace scope', async () => {
      const res = await as('amal').get(`/workspaces/${reading.id}`).expect(200);
      expect((res.body as WorkspaceSummaryResponse).role).toBe('ADMIN');
    });
  });

  it("lists a person's clubs on their profile", async () => {
    const res = await as('amal').get(`/researchers/${ids.bilal}`).expect(200);
    expect((res.body as ResearcherProfileResponse).clubs).toEqual([
      { id: theory.id, slug: theory.slug, name: theory.name },
    ]);
  });
});
