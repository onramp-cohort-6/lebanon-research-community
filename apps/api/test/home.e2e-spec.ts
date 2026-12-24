import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  AchievementListResponse,
  WorkspacePaperListResponse,
} from '@repo/contracts';
import type { PrismaClient } from '@repo/db';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { PrismaService } from '../src/database/prisma.service';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { ownerPrisma } from './owner-prisma';

// What the home page reads (task-18) through the real API and Postgres: the
// papers a member opened last, private to them, and the newest verified
// achievements.
describe('Home (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient; // the owner: fixtures only
  const run = Date.now().toString(36);
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};

  const person = async (label: string, onboarded = true) => {
    const u = await prisma.user.create({
      data: {
        email: `${label}-${run}@home-test.example`,
        name: label,
        onboardedAt: onboarded ? new Date() : null,
      },
    });
    ids[label] = u.id;
    const session = await app.get(SessionService).createSession(u.id);
    cookies[label] = `${SESSION_COOKIE_NAME}=${session}`;
  };
  const club = async (label: string, members: string[], papers: string[]) => {
    const w = await prisma.workspace.create({
      data: {
        slug: `home-${run}-${label.toLowerCase()}`,
        name: `Club ${label}`,
        kind: 'CLUB',
        joinPolicy: 'OPEN',
        memberships: {
          create: members.map((who) => ({ userId: ids[who]!, role: 'MEMBER' })),
        },
      },
    });
    ids[label] = w.id;
    for (const title of papers) {
      const paper = await prisma.paper.create({
        data: { doi: `10.5555/home-${run}-${title}`, title },
      });
      const copy = await prisma.workspacePaper.create({
        data: { workspaceId: w.id, paperId: paper.id },
      });
      ids[title] = copy.id;
    }
  };
  const open = (who: string, clubLabel: string, title: string) =>
    request(app.getHttpServer())
      .put(`/workspaces/${ids[clubLabel]}/papers/${ids[title]}/read`)
      .set('Cookie', cookies[who]!);
  const reading = async (who: string) =>
    (
      (
        await request(app.getHttpServer())
          .get('/me/reading')
          .set('Cookie', cookies[who]!)
          .expect(200)
      ).body as WorkspacePaperListResponse
    ).papers.map((p) => p.title);

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = ownerPrisma();
    for (const label of ['reader', 'other', 'outsider']) await person(label);
    await person('unfinished', false);
    await club('A', ['reader', 'other'], ['a1', 'a2', 'a3']);
    await club('B', ['reader'], ['b1', 'b2']);
  });

  afterEach(async () => {
    await prisma.paperRead.deleteMany({
      where: { workspaceId: { in: [ids.A!, ids.B!] } },
    });
  });

  afterAll(async () => {
    await prisma.workspace.deleteMany({
      where: { slug: { startsWith: `home-${run}-` } },
    });
    await prisma.paper.deleteMany({
      where: { doi: { startsWith: `10.5555/home-${run}-` } },
    });
    await prisma.user.deleteMany({
      where: { email: { endsWith: `-${run}@home-test.example` } },
    });
    await prisma.organization.deleteMany({ where: { name: `Home ${run}` } });
    await prisma.$disconnect();
    await app.close();
  });

  describe('what I was reading', () => {
    it('lists the last four opened across my clubs, newest first', async () => {
      expect(await reading('reader')).toEqual([]);
      for (const [where, title] of [
        ['A', 'a1'],
        ['B', 'b1'],
        ['A', 'a2'],
        ['B', 'b2'],
        ['A', 'a3'],
      ] as const) {
        await open('reader', where, title).expect(204);
      }
      expect(await reading('reader')).toEqual(['a3', 'b2', 'a2', 'b1']);
    });

    it('moves a paper opened again to the top, still once', async () => {
      await open('reader', 'A', 'a1').expect(204);
      await open('reader', 'B', 'b1').expect(204);
      await open('reader', 'A', 'a1').expect(204);
      expect(await reading('reader')).toEqual(['a1', 'b1']);
    });

    it('keeps one row when two tabs open the paper at once', async () => {
      const both = await Promise.all([
        open('reader', 'A', 'a1'),
        open('reader', 'A', 'a1'),
      ]);
      expect(both.map((r) => r.status)).toEqual([204, 204]);
      expect(await reading('reader')).toEqual(['a1']);
    });

    it('is private: another member of the club sees nothing', async () => {
      await open('reader', 'A', 'a1').expect(204);
      expect(await reading('other')).toEqual([]);
      // The database refuses it too, in the club's own scope
      const seen = await app
        .get(PrismaService)
        .forWorkspace(ids.A!, ids.other!, (tx) => tx.paperRead.count());
      expect(seen).toBe(0);
    });

    it('cannot be written for someone else', async () => {
      await expect(
        app.get(PrismaService).forWorkspace(ids.A!, ids.other!, (tx) =>
          tx.paperRead.create({
            data: {
              workspaceId: ids.A!,
              workspacePaperId: ids.a1!,
              userId: ids.reader!,
            },
          }),
        ),
      ).rejects.toThrow(/row-level security/);
    });

    it('forgets a club the reader left', async () => {
      await open('reader', 'A', 'a1').expect(204);
      await open('reader', 'B', 'b1').expect(204);
      const key = { workspaceId: ids.B!, userId: ids.reader! };
      await prisma.membership.deleteMany({ where: key });
      try {
        expect(await reading('reader')).toEqual(['a1']);
        const seen = await app
          .get(PrismaService)
          .forUser(ids.reader!, (tx) => tx.paperRead.count());
        expect(seen).toBe(1);
      } finally {
        await prisma.membership.create({ data: { ...key, role: 'MEMBER' } });
      }
    });

    it('answers 404 to a non-member and for a paper of another club', async () => {
      await open('outsider', 'A', 'a1').expect(404);
      await open('reader', 'A', 'b1').expect(404);
      expect(await reading('reader')).toEqual([]);
    });
  });

  it('shows the newest verified achievements of people with a profile', async () => {
    // Asking for a check needs an institution (achievement_asked_check)
    const organization = await prisma.organization.create({
      data: {
        name: `Home ${run}`,
        shortName: 'HOME',
        kind: 'UNIVERSITY',
        status: 'ACTIVE',
      },
    });
    const add = (
      who: string,
      title: string,
      status: 'VERIFIED' | 'PENDING' | 'REJECTED',
      minutesAgo: number,
    ) =>
      prisma.achievement.create({
        data: {
          userId: ids[who]!,
          type: 'AWARD',
          title: `${title} ${run}`,
          year: 2026,
          status,
          organizationId: organization.id,
          rejectionReason: status === 'REJECTED' ? 'No proof' : null,
          submittedAt: new Date(),
          reviewedAt:
            status === 'PENDING'
              ? null
              : new Date(Date.now() - minutesAgo * 60_000),
        },
      });
    await add('reader', 'Older', 'VERIFIED', 2);
    await add('other', 'Newer', 'VERIFIED', 1);
    await add('reader', 'Waiting', 'PENDING', 0);
    await add('reader', 'Refused', 'REJECTED', 0);
    await add('unfinished', 'No profile', 'VERIFIED', 0);
    const { achievements } = (
      await request(app.getHttpServer())
        .get('/achievements/recent')
        .set('Cookie', cookies.outsider!)
        .expect(200)
    ).body as AchievementListResponse;
    expect(achievements.length).toBeLessThanOrEqual(5);
    expect(
      achievements.map((a) => a.title).filter((t) => t.endsWith(run)),
    ).toEqual([`Newer ${run}`, `Older ${run}`]);
  });

  it('asks for a sign-in', async () => {
    await request(app.getHttpServer()).get('/me/reading').expect(401);
    await request(app.getHttpServer()).get('/achievements/recent').expect(401);
  });
});
