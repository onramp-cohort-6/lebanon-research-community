import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  ClubDetailResponse,
  WorkspaceListResponse,
  WorkspacePaperResponse,
  WorkspaceSummaryResponse,
} from '@repo/contracts';
import type { PrismaClient } from '@repo/db';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { ownerPrisma } from './owner-prisma';

// Who adds papers to a club's library is the club's own setting (task-117),
// through the real API and Postgres. Lookups and AI are the fakes.
describe('Who adds papers to a library (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient;
  const run = randomUUID().slice(0, 8);
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};
  let club: ClubDetailResponse;
  let other: ClubDetailResponse;
  let n = 0;

  const call = (
    who: string,
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    body?: object,
  ) =>
    request(app.getHttpServer())
      [method](path)
      .set('Cookie', cookies[who] as string)
      .send(body);
  const addByDoi = (who: string, id = club.id) =>
    call(who, 'post', `/workspaces/${id}/papers`, {
      source: 'DOI',
      identifier: `10.5555/add-${run}-${++n}`,
    });
  const startUpload = (who: string, id = club.id) =>
    call(who, 'post', '/files/uploads', {
      purpose: 'PAPER_PDF',
      workspaceId: id,
      contentType: 'application/pdf',
      sizeBytes: 1000,
      fileName: 'thesis.pdf',
    });
  // A READY PDF of this club, as a finished upload leaves it
  const pdfOf = async (who: string) =>
    (
      await prisma.storedFile.create({
        data: {
          ownerId: ids[who]!,
          workspaceId: club.id,
          purpose: 'PAPER_PDF',
          status: 'READY',
          objectKey: `paper-pdfs/${randomUUID()}.pdf`,
          contentType: 'application/pdf',
          sizeBytes: 1000,
          originalName: 'thesis.pdf',
          uploadedAt: new Date(),
        },
      })
    ).id;
  const addPdf = async (who: string, owner = who) =>
    call(who, 'post', `/workspaces/${club.id}/papers`, {
      source: 'PDF',
      fileId: await pdfOf(owner),
    });
  const setPolicy = (who: string, paperAddPolicy: string, id = club.id) =>
    call(who, 'patch', `/workspaces/${id}`, { paperAddPolicy });
  const papersIn = (id: string) =>
    prisma.workspacePaper.count({ where: { workspaceId: id } });

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = ownerPrisma();
    for (const label of ['admin', 'moderator', 'member', 'outsider']) {
      const user = await prisma.user.create({
        data: {
          email: `${label}-${run}@add-rule-test.example`,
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
    const create = async (name: string) =>
      (await call('admin', 'post', '/clubs', { name }).expect(201))
        .body as ClubDetailResponse;
    club = await create(`Adds ${run}`);
    other = await create(`Strict ${run}`);
    await prisma.membership.createMany({
      data: [club, other].flatMap(({ id }) => [
        { workspaceId: id, userId: ids.moderator!, role: 'MODERATOR' as const },
        { workspaceId: id, userId: ids.member!, role: 'MEMBER' as const },
      ]),
    });
  }, 20_000);

  afterAll(async () => {
    const users = Object.values(ids);
    await prisma.workspace.deleteMany({ where: { founderId: { in: users } } });
    await prisma.paper.deleteMany({
      where: { doi: { startsWith: `10.5555/add-${run}-` } },
    });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.$disconnect();
    await app.close();
  });

  it('starts every club on admins and moderators only', async () => {
    expect(club.paperAddPolicy).toBe('MODERATORS');
    await addByDoi('admin').expect(201);
    await addByDoi('moderator').expect(201);
    const refused = await addByDoi('member').expect(403);
    expect(refused.body).toMatchObject({
      message: 'Only moderators and admins can add papers in this club.',
    });
    await startUpload('member').expect(403);
    // Even with a finished upload in hand, from before the rule changed
    expect((await addPdf('member')).status).toBe(403);
    expect(await papersIn(club.id)).toBe(2);
  });

  it('lets every member add by id and as a PDF once an admin says so', async () => {
    const saved = await setPolicy('admin', 'MEMBERS').expect(200);
    expect(saved.body).toMatchObject({ paperAddPolicy: 'MEMBERS' });

    const added = await addByDoi('member').expect(201);
    expect(added.body).toMatchObject({ addedBy: { id: ids.member } });
    await startUpload('member').expect(201);
    expect((await addPdf('member')).status).toBe(201);
    // Someone else's upload is still not theirs to add
    expect((await addPdf('member', 'moderator')).status).toBe(400);
    expect(await papersIn(club.id)).toBe(2);
  });

  it('closes again when an admin goes back, and keeps what was added', async () => {
    await setPolicy('admin', 'MEMBERS').expect(200);
    await addByDoi('member').expect(201);
    await setPolicy('admin', 'MODERATORS').expect(200);
    await addByDoi('member').expect(403);
    await startUpload('member').expect(403);
    expect(await papersIn(club.id)).toBe(1);
  });

  it('opens one club only, and never to someone outside it', async () => {
    await setPolicy('admin', 'MEMBERS').expect(200);
    await addByDoi('member', other.id).expect(403);
    await startUpload('member', other.id).expect(403);
    await addByDoi('outsider').expect(404);
    await startUpload('outsider').expect(404);
    expect(await papersIn(other.id)).toBe(0);
  });

  it.each([
    ['moderator', 403],
    ['member', 403],
    ['outsider', 404],
  ])('does not let a %s change the setting (%i)', async (who, status) => {
    await setPolicy(who, 'MEMBERS').expect(status);
    await addByDoi('member').expect(403);
  });

  it('refuses a value that is not a choice, in the API and the database', async () => {
    await setPolicy('admin', 'EVERYONE').expect(400);
    await expect(
      prisma.workspace.update({
        where: { id: club.id },
        data: { paperAddPolicy: 'EVERYONE' },
      }),
    ).rejects.toThrow(/workspace_paper_add_policy_check/);
  });

  it('leaves the setting alone when another one is saved', async () => {
    await setPolicy('admin', 'MEMBERS').expect(200);
    const saved = await call('admin', 'patch', `/workspaces/${club.id}`, {
      cadence: 'Monthly',
    }).expect(200);
    expect(saved.body).toMatchObject({ paperAddPolicy: 'MEMBERS' });
  });

  it('keeps removing to moderators and admins, even for your own paper', async () => {
    await setPolicy('admin', 'MEMBERS').expect(200);
    const { id } = (await addByDoi('member').expect(201))
      .body as WorkspacePaperResponse;
    const path = `/workspaces/${club.id}/papers/${id}`;
    await call('member', 'delete', path).expect(403);
    expect(await papersIn(club.id)).toBe(1);
    await call('moderator', 'delete', path).expect(204);
    expect(await papersIn(club.id)).toBe(0);
  });

  it('tells the web who may add, in the list and for one club', async () => {
    const seenBy = async (who: string) => {
      const one = (await call(who, 'get', `/workspaces/${club.id}`).expect(200))
        .body as WorkspaceSummaryResponse;
      const { workspaces } = (
        await call(who, 'get', '/workspaces/mine').expect(200)
      ).body as WorkspaceListResponse;
      const listed = workspaces.find((w) => w.id === club.id);
      expect(listed).toEqual(one);
      return one.canAddPapers;
    };
    expect(await seenBy('admin')).toBe(true);
    expect(await seenBy('moderator')).toBe(true);
    expect(await seenBy('member')).toBe(false);
    await setPolicy('admin', 'MEMBERS').expect(200);
    expect(await seenBy('member')).toBe(true);
  });
});
