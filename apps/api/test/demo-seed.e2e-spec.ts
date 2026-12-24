import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  ClubDetailResponse,
  MemberListResponse,
  PaperReaderResponse,
  ResearcherProfileResponse,
  WorkspacePaperListResponse,
} from '@repo/contracts';
import type { PrismaClient } from '@repo/db';
import { EMBEDDING_MODEL } from '../src/ai/ai.constants';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { ownerPrisma } from './owner-prisma';

// The demo script (PROJECT_CONTEXT.md section 9) on the seeded data, through
// the real API (task-29). Needs `npm run db:seed`, as CI runs. It joins with a
// person of its own and changes no seeded row.
describe('Demo on the seeded data (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient;
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};
  const FIRST = 'beirut-ai-reading-club';
  const SECOND = 'biomed-journal-club';
  const LAB = 'aub-ai-lab';
  let requestId: string | undefined;

  const as = (who: string) => {
    const agent = request.agent(app.getHttpServer());
    agent.set('Cookie', cookies[who]!);
    return agent;
  };
  const library = async (who: string, club: string) =>
    (
      (await as(who).get(`/workspaces/${ids[club]}/papers`).expect(200))
        .body as WorkspacePaperListResponse
    ).papers;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = ownerPrisma();

    for (const slug of [FIRST, SECOND, LAB]) {
      const club = await prisma.workspace.findUnique({ where: { slug } });
      if (!club) throw new Error(`${slug} is missing: run npm run db:seed`);
      ids[slug] = club.id;
    }
    for (const [who, email] of [
      ['layla', 'layla.haddad@aub.example'],
      ['karim', 'karim.nassar@cnrs.example'],
      ['rana', 'rana.khoury@lau.example'],
      ['elie', 'elie.saad@aub.example'],
    ] as const) {
      ids[who] = (await prisma.user.findUniqueOrThrow({ where: { email } })).id;
    }
    const visitor = await prisma.user.create({
      data: {
        email: `visitor-${randomUUID()}@demo-seed-test.example`,
        name: 'visitor',
        onboardedAt: new Date(),
      },
    });
    ids.visitor = visitor.id;
    for (const who of ['layla', 'karim', 'rana', 'elie', 'visitor']) {
      cookies[who] =
        `${SESSION_COOKIE_NAME}=${await app.get(SessionService).createSession(ids[who]!)}`;
    }
  }, 60_000);

  afterAll(async () => {
    // The notice to the admin outlives the visitor who caused it
    await prisma.notification.deleteMany({
      where: { idempotencyKey: { startsWith: `join-request:${requestId}:` } },
    });
    await prisma.user.delete({ where: { id: ids.visitor } });
    await prisma.$disconnect();
    await app.close();
  });

  it('1: a profile with verified achievements, and a connection to answer', async () => {
    const profile = (
      await as('karim').get(`/researchers/${ids.layla}`).expect(200)
    ).body as ResearcherProfileResponse;
    const verified = profile.achievements.filter(
      (a) => a.status === 'VERIFIED',
    );
    expect(verified.length).toBeGreaterThanOrEqual(2);
    // PENDING_RECEIVED on a fresh seed; CONNECTED once someone tried the demo
    expect(profile.connectionStatus).not.toBe('NONE');

    // No verified entry was decided by its own owner or by a non-admin
    const rows = await prisma.achievement.findMany({
      where: { user: { email: { endsWith: '.example' } }, status: 'VERIFIED' },
      select: { userId: true, reviewedById: true, organizationId: true },
    });
    for (const row of rows.filter((r) => r.userId === ids.layla)) {
      expect(row.reviewedById).not.toBe(row.userId);
      expect(
        await prisma.organizationAdmin.count({
          where: {
            userId: row.reviewedById!,
            organizationId: row.organizationId!,
          },
        }),
      ).toBeGreaterThan(0);
    }
  });

  it('2: joining by approval, and who cannot rate', async () => {
    const rate = (who: string) =>
      as(who).put(`/clubs/${FIRST}/rating`).send({ stars: 5 });
    await rate('visitor').expect(403); // not a member
    await rate('layla').expect(403); // admin and founder

    const asked = (
      await as('visitor').post(`/clubs/${FIRST}/join`).send({}).expect(200)
    ).body as ClubDetailResponse;
    expect(asked).toMatchObject({ myRole: null, hasPendingJoinRequest: true });
    await as('visitor').get(`/workspaces/${ids[FIRST]}/papers`).expect(404);

    const members = (
      await as('layla').get(`/workspaces/${ids[FIRST]}/members`).expect(200)
    ).body as MemberListResponse;
    const waiting = members.joinRequests.find((r) => r.user.id === ids.visitor);
    requestId = waiting?.id;
    await as('layla')
      .patch(`/workspaces/${ids[FIRST]}/join-requests/${waiting?.id}`)
      .send({ decision: 'APPROVE' })
      .expect(200);
    expect((await library('visitor', FIRST)).length).toBeGreaterThan(0);
  });

  it('2: the counters of every seeded club match its ratings', async () => {
    for (const slug of [FIRST, SECOND, LAB]) {
      const club = await prisma.workspace.findUniqueOrThrow({
        where: { slug },
        include: { clubRatings: true },
      });
      const admins = await prisma.membership.findMany({
        where: { workspaceId: club.id, role: 'ADMIN' },
      });
      const sum = club.clubRatings.reduce((total, r) => total + r.stars, 0);
      expect(club.ratingCount).toBe(club.clubRatings.length);
      expect(club.ratingSum).toBe(sum);
      for (const part of ['clarity', 'activity', 'mentorship'] as const) {
        const given = club.clubRatings.flatMap((r) => r[part] ?? []);
        expect(club[`${part}Count`]).toBe(given.length);
        expect(club[`${part}Sum`]).toBe(given.reduce((a, b) => a + b, 0));
      }
      const raters = club.clubRatings.map((r) => r.userId);
      expect(raters).not.toContain(club.founderId);
      for (const admin of admins) expect(raters).not.toContain(admin.userId);
    }
  });

  it('3: every library has a paper that is indexed and opens at once', async () => {
    for (const [who, club] of [
      ['layla', FIRST],
      ['rana', SECOND],
      ['elie', LAB],
    ] as const) {
      const paper = (await library(who, club)).find(
        (p) => p.arxivId && p.index.status === 'INDEXED',
      );
      const { sections } = (
        await as(who)
          .get(`/workspaces/${ids[club]}/papers/${paper?.id}/text`)
          .expect(200)
      ).body as PaperReaderResponse;
      expect(sections.length).toBeGreaterThan(5);
      // The credit its licence asks for
      expect(sections.at(-1)?.heading).toBe('Source and licence');
      expect(JSON.stringify(sections.at(-1))).toContain('CC BY 4.0');
      // Every chunk has its vector, or search would miss it
      const chunks = await prisma.$queryRaw<{ all: number; ready: number }[]>`
        SELECT count(*)::int AS all, count(embedding)::int AS ready
        FROM "public"."paper_chunk"
        WHERE workspace_paper_id = ${paper?.id}::uuid
          AND embedding_model = ${EMBEDDING_MODEL}`;
      expect(chunks[0]!.all).toBeGreaterThan(5);
      expect(chunks[0]!.ready).toBe(chunks[0]!.all);
    }
  });

  it("4: another club's member cannot reach the first club's paper", async () => {
    const [paper] = await library('layla', FIRST);
    // Karim is in the second club only, unless someone tried the demo as him
    await as('rana').get(`/workspaces/${ids[SECOND]}/papers`).expect(200);
    await as('rana')
      .get(`/workspaces/${ids[FIRST]}/papers/${paper!.id}/text`)
      .expect(404);
    await as('rana')
      .get(`/workspaces/${ids[SECOND]}/papers/${paper!.id}/text`)
      .expect(404);
  });
});
