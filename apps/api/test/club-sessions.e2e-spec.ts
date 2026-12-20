import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  ApiErrorResponse,
  ClubSessionListResponse,
  ClubSessionResponse,
} from '@repo/contracts';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import type { PrismaClient } from '@repo/db';
import { ownerPrisma } from './owner-prisma';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';

const HOUR = 60 * 60 * 1000;
const inHours = (hours: number) =>
  new Date(Date.now() + hours * HOUR).toISOString();

// Club sessions through the real API and Postgres (task-32): who may schedule
// and edit, what the lists show, and that one club never sees another's.
describe('Club sessions (e2e)', () => {
  let app: INestApplication<App>;
  // Fixtures write as the owner: the app under test is bound by row-level
  // security as cedar_app (task-26, test/owner-prisma.ts)
  let prisma: PrismaClient;
  const run = Date.now().toString(36);
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};

  const person = async (label: string) => {
    const u = await prisma.user.create({
      data: {
        email: `${label}-${run}@sessions-test.example`,
        name: label,
        onboardedAt: new Date(),
      },
    });
    ids[label] = u.id;
    const session = await app.get(SessionService).createSession(u.id);
    cookies[label] = `${SESSION_COOKIE_NAME}=${session}`;
  };
  const club = async (
    label: string,
    members: [string, 'ADMIN' | 'MODERATOR' | 'MEMBER'][],
  ) => {
    const w = await prisma.workspace.create({
      data: {
        slug: `sessions-${run}-${label.toLowerCase()}`,
        name: `Club ${label}`,
        kind: 'CLUB',
        joinPolicy: 'APPROVAL_REQUIRED',
      },
    });
    ids[label] = w.id;
    await prisma.membership.createMany({
      data: members.map(([who, role]) => ({
        workspaceId: w.id,
        userId: ids[who]!,
        role,
      })),
    });
  };
  const call = (
    who: string,
    method: 'get' | 'post' | 'patch',
    path: string,
    body?: object,
  ) => {
    const req = request(app.getHttpServer())
      [method](path)
      .set('Cookie', cookies[who] as string);
    return body ? req.send(body) : req;
  };
  const details = (change: object = {}) => ({
    title: 'Attention, sections 3 and 4',
    startsAt: inHours(48),
    location: 'Bechtel 314',
    meetingUrl: '',
    hostId: ids.mod,
    ...change,
  });
  const schedule = async (who: string, where: string, change: object = {}) =>
    (
      await call(
        who,
        'post',
        `/workspaces/${ids[where]}/sessions`,
        details(change),
      ).expect(201)
    ).body as ClubSessionResponse;
  const titles = async (who: string, path: string) =>
    (
      (await call(who, 'get', path).expect(200)).body as ClubSessionListResponse
    ).sessions.map((s) => s.title);

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = ownerPrisma();

    // admin, mod and member are in club A, outsider runs B, member is in both
    for (const label of ['admin', 'mod', 'member', 'outsider'])
      await person(label);
    await club('A', [
      ['admin', 'ADMIN'],
      ['mod', 'MODERATOR'],
      ['member', 'MEMBER'],
    ]);
    await club('B', [
      ['outsider', 'ADMIN'],
      ['member', 'MEMBER'],
    ]);
  });

  afterEach(async () => {
    await prisma.clubSession.deleteMany({
      where: { workspaceId: { in: [ids.A!, ids.B!] } },
    });
  });

  afterAll(async () => {
    await prisma.workspace.deleteMany({
      where: { slug: { startsWith: `sessions-${run}-` } },
    });
    await prisma.user.deleteMany({
      where: { email: { endsWith: `-${run}@sessions-test.example` } },
    });
    await prisma.$disconnect();
    await app.close();
  });

  it('lets a moderator schedule a session every member sees', async () => {
    const startsAt = inHours(48);
    const created = await schedule('mod', 'A', { startsAt });
    expect(created).toEqual({
      id: expect.any(String) as string,
      title: 'Attention, sections 3 and 4',
      startsAt,
      location: 'Bechtel 314',
      meetingUrl: null,
      host: { id: ids.mod, name: 'mod' },
      focusPaper: null,
      workspace: {
        id: ids.A,
        slug: `sessions-${run}-a`,
        name: 'Club A',
      },
    });
    const res = await call('member', 'get', `/workspaces/${ids.A}/sessions`);
    expect(res.body).toEqual({ sessions: [created] });
  });

  it('refuses a plain member with 403, for a new session and an edit', async () => {
    const path = `/workspaces/${ids.A}/sessions`;
    await call('member', 'post', path, details()).expect(403);
    const s = await schedule('admin', 'A');
    await call('member', 'patch', `${path}/${s.id}`, details()).expect(403);
    expect(await titles('member', path)).toEqual([s.title]);
  });

  it('answers 404 to a non-member, for reading, scheduling and editing', async () => {
    const s = await schedule('mod', 'A');
    const path = `/workspaces/${ids.A}/sessions`;
    await call('outsider', 'get', path).expect(404);
    await call('outsider', 'post', path, details()).expect(404);
    await call('outsider', 'patch', `${path}/${s.id}`, details()).expect(404);
  });

  it("never edits another club's session through one's own club", async () => {
    const s = await schedule('mod', 'A');
    await call(
      'outsider',
      'patch',
      `/workspaces/${ids.B}/sessions/${s.id}`,
      details({ title: 'Taken over', hostId: ids.outsider }),
    ).expect(404);
    expect(
      await prisma.clubSession.findUnique({ where: { id: s.id } }),
    ).toMatchObject({ title: s.title, workspaceId: ids.A });
  });

  it('edits the details of a session', async () => {
    const s = await schedule('mod', 'A');
    const startsAt = inHours(72);
    const res = await call(
      'admin',
      'patch',
      `/workspaces/${ids.A}/sessions/${s.id}`,
      {
        title: 'Moved online',
        startsAt,
        location: '  ',
        meetingUrl: 'https://meet.example.com/a',
        hostId: ids.admin,
      },
    ).expect(200);
    expect(res.body).toEqual({
      ...s,
      title: 'Moved online',
      startsAt,
      location: null,
      meetingUrl: 'https://meet.example.com/a',
      host: { id: ids.admin, name: 'admin' },
    });
  });

  it('still lets a running session, whose host stepped down, change rooms', async () => {
    const startsAt = new Date(Date.now() - HOUR / 2);
    const s = await prisma.clubSession.create({
      data: {
        workspaceId: ids.A!,
        hostId: ids.member,
        title: 'Running now',
        startsAt,
        location: 'Room 1',
      },
    });
    const path = `/workspaces/${ids.A}/sessions/${s.id}`;
    const same = {
      title: s.title,
      startsAt: startsAt.toISOString(),
      hostId: ids.member,
    };
    const res = await call('mod', 'patch', path, {
      ...same,
      location: 'Room 2',
    }).expect(200);
    expect((res.body as ClubSessionResponse).location).toBe('Room 2');
    await call('mod', 'patch', path, {
      ...same,
      location: 'Room 2',
      startsAt: inHours(-1),
    }).expect(400);
  });

  it.each([
    ['a past time', { startsAt: inHours(-1) }],
    ['a time with no zone', { startsAt: '2030-01-01T18:00' }],
    ['no place and no link', { location: '', meetingUrl: '' }],
    ['a link that runs code', { meetingUrl: 'javascript:alert(1)' }],
    ['a blank title', { title: '   ' }],
  ])('refuses %s with 400', async (_, change) => {
    const res = await call(
      'mod',
      'post',
      `/workspaces/${ids.A}/sessions`,
      details(change),
    ).expect(400);
    expect((res.body as ApiErrorResponse).statusCode).toBe(400);
  });

  it('refuses a host who is a plain member or from another club', async () => {
    for (const hostId of [ids.member, ids.outsider])
      await call(
        'mod',
        'post',
        `/workspaces/${ids.A}/sessions`,
        details({ hostId }),
      ).expect(400);
  });

  it('lists upcoming sessions soonest first and drops the ones that are over', async () => {
    await schedule('mod', 'A', { title: 'Later', startsAt: inHours(72) });
    await schedule('mod', 'A', { title: 'Sooner', startsAt: inHours(24) });
    await prisma.clubSession.createMany({
      data: [
        { title: 'Still running', startsAt: new Date(inHours(-1)) },
        { title: 'Over', startsAt: new Date(inHours(-3)) },
      ].map((s) => ({ ...s, workspaceId: ids.A!, location: 'Room 1' })),
    });
    expect(await titles('member', `/workspaces/${ids.A}/sessions`)).toEqual([
      'Still running',
      'Sooner',
      'Later',
    ]);
  });

  it("gathers a person's sessions from all their clubs, and no others", async () => {
    await schedule('mod', 'A', { title: 'In A', startsAt: inHours(48) });
    await schedule('outsider', 'B', {
      title: 'In B',
      startsAt: inHours(24),
      hostId: ids.outsider,
    });
    expect(await titles('member', '/me/sessions')).toEqual(['In B', 'In A']);
    expect(await titles('mod', '/me/sessions')).toEqual(['In A']);
    expect(await titles('outsider', '/me/sessions')).toEqual(['In B']);
  });

  it('asks for a sign-in', async () => {
    await request(app.getHttpServer()).get('/me/sessions').expect(401);
  });

  it('keeps the session when its host deletes their account', async () => {
    await person('leaving');
    await prisma.membership.create({
      data: {
        workspaceId: ids.A!,
        userId: ids.leaving!,
        role: 'MODERATOR',
      },
    });
    await schedule('mod', 'A', { hostId: ids.leaving });
    await prisma.user.delete({ where: { id: ids.leaving } });
    const res = await call('mod', 'get', `/workspaces/${ids.A}/sessions`);
    expect((res.body as ClubSessionListResponse).sessions).toMatchObject([
      { host: null },
    ]);
  });

  it('keeps its rules in the database too', async () => {
    const row = {
      workspaceId: ids.A!,
      title: 'Direct write',
      startsAt: new Date(inHours(24)),
      location: 'Room 1',
    };
    const refused = (change: object, constraint: string) =>
      expect(
        prisma.clubSession.create({ data: { ...row, ...change } }),
      ).rejects.toThrow(constraint);
    await refused({ title: 'ab' }, 'club_session_title_check');
    await refused({ location: null }, 'club_session_place_check');
    await refused(
      { meetingUrl: 'javascript:alert(1)' },
      'club_session_meeting_url_check',
    );
  });
});
