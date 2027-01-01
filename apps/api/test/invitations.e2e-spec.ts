import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type {
  ClubDetailResponse,
  InvitationListResponse,
  InvitationPreviewResponse,
  MemberListResponse,
  MembershipRole,
  WorkspaceSummaryResponse,
} from '@repo/contracts';
import type { Prisma, PrismaClient } from '@repo/db';
import type { Job } from 'bullmq';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { SessionService } from '../src/auth/session.service';
import { hashInvitationToken } from '../src/invitations/invitation-rules';
import { MAIL_JOBS } from '../src/mail/mail.constants';
import {
  MailProcessor,
  type SendInvitationJobData,
} from '../src/mail/mail.processor';
import { MailService } from '../src/mail/mail.service';
import { MailTransport } from '../src/mail/mail.transport';
import { ownerPrisma } from './owner-prisma';

// Invitations through the real API and Postgres (task-14): who may send them,
// whose link works, that it works once and not after it expires, and the mail
// job. The job is taken from the queue and given to the worker's processor
// here: e2e files share one Redis, so another file's worker could take it.
describe('Invitations (e2e)', () => {
  let app: INestApplication<App>;
  // Fixtures write as the owner: the app under test is bound by row-level
  // security as cedar_app (task-26, test/owner-prisma.ts)
  let prisma: PrismaClient;
  const run = `i${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};
  const jobs: SendInvitationJobData[] = [];
  // The SMTP hand-off: the worker renders the email and gives it to it
  const sendEmail = jest.fn<
    Promise<void>,
    [{ to: string; subject: string; text?: string }]
  >();

  const emailOf = (label: string) => `${label}-${run}@invites-test.example`;
  const person = async (label: string, onboarded = true) => {
    const u = await prisma.user.create({
      data: {
        email: emailOf(label),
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
      delete: (path: string) => request(server).delete(path).set('Cookie', c),
    };
  };
  const create = async (who: string, name: string, joinPolicy: string) =>
    (
      await as(who)
        .post('/clubs')
        .send({ name: `${name} ${run}`, joinPolicy })
        .expect(201)
    ).body as ClubDetailResponse;

  let club: ClubDetailResponse; // INVITE_ONLY, run by admin
  let other: ClubDetailResponse; // INVITE_ONLY, run by admin2

  type Target = { userId: string } | { email: string };
  const invite = (
    target: Target,
    role: MembershipRole = 'MEMBER',
    who = 'admin',
    workspaceId = club.id,
  ) =>
    as(who)
      .post(`/workspaces/${workspaceId}/invitations`)
      .send({ by: 'userId' in target ? 'USER' : 'EMAIL', ...target, role });
  /** Sends an invitation and returns the token its email would carry. */
  const tokenFor = async (target: Target, role?: MembershipRole) => {
    await invite(target, role).expect(201);
    return jobs.at(-1)!.token;
  };
  const preview = (who: string, token: string) =>
    as(who).post('/invitations/preview').send({ token });
  const accept = (who: string, token: string) =>
    as(who).post('/invitations/accept').send({ token });
  const list = async (who = 'admin', workspaceId = club.id) =>
    (
      (await as(who).get(`/workspaces/${workspaceId}/invitations`).expect(200))
        .body as InvitationListResponse
    ).invitations;
  const roleOf = async (who: string) =>
    (
      (await as('admin').get(`/workspaces/${club.id}/members`).expect(200))
        .body as MemberListResponse
    ).members.find((m) => m.user.id === ids[who])?.role;
  /**
   * Sends a request while another transaction holds the rows `lock` wrote,
   * gives it time to reach them, lets that transaction finish, and returns the
   * answer.
   */
  const sendDuring = async (
    lock: (tx: Prisma.TransactionClient) => Promise<unknown>,
    send: () => request.Test,
    finish?: (tx: Prisma.TransactionClient) => Promise<unknown>,
  ) => {
    let answer: Promise<request.Response> | undefined;
    await prisma.$transaction(async (tx) => {
      await lock(tx);
      answer = send().then((res) => res);
      await new Promise((resolve) => setTimeout(resolve, 500));
      await finish?.(tx);
    });
    return answer as Promise<request.Response>;
  };
  const work = (data: SendInvitationJobData) =>
    app.get(MailProcessor).process({
      id: '1',
      name: MAIL_JOBS.SEND_INVITATION,
      data,
    } as Job<SendInvitationJobData>);

  // Creates many people and clubs: more than the default 5 s on a busy runner
  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = ownerPrisma();
    // Only the invitation is caught: the whole queue mocked would also swallow
    // emails this app's other workers queue for other files' jobs
    jest
      .spyOn(app.get(MailService), 'enqueueInvitation')
      .mockImplementation((data) => {
        jobs.push(data);
        return Promise.resolve();
      });
    // This app is not to deliver mail: e2e files share one Redis, and with the
    // transport mocked its worker would swallow other files' emails. The
    // tests call the processor directly instead.
    await app.get(MailProcessor).worker.close();
    jest.spyOn(app.get(MailTransport), 'send').mockImplementation(sendEmail);

    for (const label of [
      'admin',
      'demoted',
      'returning',
      'raced',
      'approved',
      'admin2',
      'moderator',
      'member',
      'outsider',
      'byemail',
      'byuser',
      'late',
      'again',
      'withdrawn',
      'racer',
      'asker',
    ]) {
      await person(label);
    }
    await person('newcomer', false);
    club = await create('admin', 'Invite', 'INVITE_ONLY');
    other = await create('admin2', 'Other', 'INVITE_ONLY');
    await prisma.membership.createMany({
      data: [
        { workspaceId: club.id, userId: ids.moderator!, role: 'MODERATOR' },
        { workspaceId: club.id, userId: ids.member!, role: 'MEMBER' },
      ],
    });
  }, 60_000);

  beforeEach(() => {
    sendEmail.mockReset().mockResolvedValue(undefined);
  });

  afterAll(async () => {
    const users = Object.values(ids);
    await prisma.workspace.deleteMany({ where: { founderId: { in: users } } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.$disconnect();
    await app.close();
  });

  it('invites by email: the link shows the club, then makes them a member with its role', async () => {
    // Typed with capitals and spaces, stored as the account has it
    const token = await tokenFor(
      { email: `  ${emailOf('byemail').toUpperCase()} ` },
      'MODERATOR',
    );
    expect(await list()).toContainEqual(
      expect.objectContaining({
        user: null,
        email: emailOf('byemail'),
        role: 'MODERATOR',
      }),
    );

    const shown = (await preview('byemail', token).expect(200))
      .body as InvitationPreviewResponse;
    expect(shown).toMatchObject({
      workspace: { slug: club.slug, name: club.name, kind: 'CLUB' },
      role: 'MODERATOR',
      invitedBy: 'admin',
    });
    expect(await roleOf('byemail')).toBeUndefined(); // looking is not joining

    const joined = (await accept('byemail', token).expect(200))
      .body as WorkspaceSummaryResponse;
    expect(joined).toEqual({
      id: club.id,
      slug: club.slug,
      name: club.name,
      kind: 'CLUB',
      role: 'MODERATOR',
      canAddPapers: true,
    });
    expect(await roleOf('byemail')).toBe('MODERATOR');
    expect((await list()).map((i) => i.email)).not.toContain(
      emailOf('byemail'),
    );
  });

  it('invites a person by their account, and refuses the link once it was used', async () => {
    const token = await tokenFor({ userId: ids.byuser! });
    expect(await list()).toContainEqual(
      expect.objectContaining({
        user: { id: ids.byuser, name: 'byuser' },
        email: null,
      }),
    );
    await accept('byuser', token).expect(200);
    expect(await roleOf('byuser')).toBe('MEMBER');

    await accept('byuser', token).expect(410);
    await preview('byuser', token).expect(410);
    // Not even after they left the club
    await prisma.membership.deleteMany({
      where: { workspaceId: club.id, userId: ids.byuser! },
    });
    await accept('byuser', token).expect(410);
    expect(await roleOf('byuser')).toBeUndefined();
    // Nor once they are invited again: it was used, not withdrawn
    await tokenFor({ userId: ids.byuser! });
    await preview('byuser', token).expect(410);
    await accept('byuser', token).expect(410);
  });

  it('refuses an expired link and no longer lists it', async () => {
    const token = await tokenFor({ userId: ids.late! });
    await prisma.invitation.update({
      where: { tokenHash: hashInvitationToken(token) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await preview('late', token).expect(410);
    await accept('late', token).expect(410);
    expect(await roleOf('late')).toBeUndefined();
    expect((await list()).map((i) => i.user?.id)).not.toContain(ids.late);

    // The admin can invite them again
    await accept('late', await tokenFor({ userId: ids.late! })).expect(200);
  });

  it("gives someone else's link, an unknown one and a broken one no details", async () => {
    const token = await tokenFor({ email: emailOf('nobody') });
    const wrong = await accept('outsider', token).expect(404);
    const unknown = await accept('outsider', 'a'.repeat(64)).expect(404);
    expect((wrong.body as { message: string }).message).toBe(
      (unknown.body as { message: string }).message,
    );
    await preview('outsider', token).expect(404);
    await preview('admin', token).expect(404); // not even the sender
    await preview('outsider', 'not-a-token').expect(400);
    await request(app.getHttpServer())
      .post('/invitations/accept')
      .send({ token })
      .expect(401);
    expect(await roleOf('outsider')).toBeUndefined();
  });

  it('asks a new account to finish the profile first, and keeps the link open', async () => {
    const token = await tokenFor({ email: emailOf('newcomer') });
    await preview('newcomer', token).expect(200);
    await accept('newcomer', token).expect(403);
    await prisma.user.update({
      where: { id: ids.newcomer! },
      data: { onboardedAt: new Date() },
    });
    await accept('newcomer', token).expect(200);
  });

  it('replaces the open invitation when the same person is invited again', async () => {
    const first = await tokenFor({ userId: ids.again! }, 'ADMIN');
    const second = await tokenFor({ userId: ids.again! }, 'MEMBER');
    expect((await list()).filter((i) => i.user?.id === ids.again)).toHaveLength(
      1,
    );
    await accept('again', first).expect(404);
    await accept('again', second).expect(200);
    expect(await roleOf('again')).toBe('MEMBER');
  });

  it('lets only the newest invitation in, sent to the account or to its email', async () => {
    const older = await tokenFor({ userId: ids.demoted! }, 'ADMIN');
    const newer = await tokenFor({ email: emailOf('demoted') }, 'MEMBER');
    await preview('demoted', older).expect(404);
    await accept('demoted', older).expect(404);
    expect(await roleOf('demoted')).toBeUndefined();
    await accept('demoted', newer).expect(200);
    expect(await roleOf('demoted')).toBe('MEMBER');
  });

  it('keeps an older link closed after the newest was used and the member removed', async () => {
    const older = await tokenFor({ email: emailOf('returning') }, 'ADMIN');
    const newer = await tokenFor({ userId: ids.returning! }, 'MEMBER');
    await accept('returning', newer).expect(200);
    await prisma.membership.deleteMany({
      where: { workspaceId: club.id, userId: ids.returning! },
    });
    await accept('returning', older).expect(404);
    expect(await roleOf('returning')).toBeUndefined();
  });

  it('stops a withdrawn link, and lets no other club withdraw it', async () => {
    const token = await tokenFor({ userId: ids.withdrawn! });
    const { id } = (await list()).find((i) => i.user?.id === ids.withdrawn)!;
    await as('admin2')
      .delete(`/workspaces/${other.id}/invitations/${id}`)
      .expect(404);
    expect(await list('admin2', other.id)).toEqual([]);

    await as('admin')
      .delete(`/workspaces/${club.id}/invitations/${id}`)
      .expect(200);
    await accept('withdrawn', token).expect(404);
    await as('admin')
      .delete(`/workspaces/${club.id}/invitations/${id}`)
      .expect(404);
  });

  it('answers 404 when the invitation is withdrawn while it is being accepted', async () => {
    const token = await tokenFor({ userId: ids.raced! });
    const answer = await sendDuring(
      (tx) =>
        tx.invitation.delete({
          where: { tokenHash: hashInvitationToken(token) },
        }),
      () => accept('raced', token),
    );
    expect(answer.status).toBe(404);
    expect(await roleOf('raced')).toBeUndefined();
  });

  it('only lets an admin of the club send, list or withdraw', async () => {
    const path = `/workspaces/${club.id}/invitations`;
    await invite({ email: emailOf('listed') }).expect(201);
    const { id } = (await list())[0]!;
    for (const [who, status] of [
      ['member', 403],
      ['moderator', 403],
      ['outsider', 404],
      ['admin2', 404],
    ] as const) {
      await as(who).get(path).expect(status);
      await invite({ userId: ids.racer! }, 'ADMIN', who).expect(status);
      await as(who).delete(`${path}/${id}`).expect(status);
    }
  });

  it('refuses a member, an unknown person, and a body that names nobody', async () => {
    await invite({ userId: ids.member! }).expect(409);
    await invite({ userId: club.id }).expect(404);
    await invite({ email: 'not-an-address' }).expect(400);
    await as('admin')
      .post(`/workspaces/${club.id}/invitations`)
      .send({ by: 'EMAIL', role: 'MEMBER' })
      .expect(400);
    // By email the admin is not told; the link itself changes nothing
    const token = await tokenFor({ email: emailOf('member') }, 'ADMIN');
    await accept('member', token).expect(409);
    expect(await roleOf('member')).toBe('MEMBER');
  });

  it('lets a double click in once', async () => {
    const token = await tokenFor({ userId: ids.racer! });
    const answers = await Promise.all([
      accept('racer', token),
      accept('racer', token),
    ]);
    expect(answers.map((a) => a.status).sort()).toEqual([200, 410]);
  });

  it('answers the request to join that was waiting', async () => {
    await prisma.joinRequest.create({
      data: { workspaceId: club.id, userId: ids.asker!, status: 'PENDING' },
    });
    await accept('asker', await tokenFor({ userId: ids.asker! })).expect(200);
    expect(
      await prisma.joinRequest.count({
        where: { workspaceId: club.id, userId: ids.asker! },
      }),
    ).toBe(0);
  });

  it('does not deadlock with an admin approving their request to join', async () => {
    const asked = await prisma.joinRequest.create({
      data: { workspaceId: club.id, userId: ids.approved!, status: 'PENDING' },
    });
    const token = await tokenFor({ userId: ids.approved! });
    // The approval's two writes, in its order, with the accept in between
    const answer = await sendDuring(
      (tx) =>
        tx.joinRequest.update({
          where: { id: asked.id },
          data: { status: 'APPROVED', decidedAt: new Date() },
        }),
      () => accept('approved', token),
      (tx) =>
        tx.membership.create({
          data: {
            workspaceId: club.id,
            userId: ids.approved!,
            role: 'MEMBER',
          },
        }),
    );
    expect(answer.status).toBe(409);
    expect(await roleOf('approved')).toBe('MEMBER');
  });

  describe('the mail job', () => {
    it('carries the workspace and emails the link, and the database keeps only a hash', async () => {
      const email = emailOf('mailed');
      const token = await tokenFor({ email }, 'MODERATOR');
      const job = jobs.at(-1)!;
      expect(job).toMatchObject({
        workspaceId: club.id,
        invitedById: ids.admin,
      });

      await work(job);
      expect(sendEmail).toHaveBeenCalledTimes(1);
      const mail = sendEmail.mock.calls[0]![0];
      expect(mail.to).toBe(email);
      expect(mail.subject).toContain(club.name);
      expect(mail.text).toContain(`/invitations/accept?token=${token}`);
      expect(mail.text).toContain('as a moderator');

      const row = await prisma.invitation.findUniqueOrThrow({
        where: { id: job.invitationId },
      });
      expect(JSON.stringify(row)).not.toContain(token);
    });

    it('sends nothing when the job names another club, or the invitation was replaced', async () => {
      const target = { email: emailOf('scoped') };
      await tokenFor(target);
      const job = jobs.at(-1)!;
      await work({ ...job, workspaceId: other.id });
      await work({ ...job, workspaceId: other.id, invitedById: ids.admin2! });
      await work({ ...job, invitedById: ids.member! });
      await tokenFor(target);
      await work(job);
      expect(sendEmail).not.toHaveBeenCalled();
    });

    it('sends nothing once the invitation expired', async () => {
      const token = await tokenFor({ email: emailOf('stale') });
      await prisma.invitation.update({
        where: { tokenHash: hashInvitationToken(token) },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      await work(jobs.at(-1)!);
      expect(sendEmail).not.toHaveBeenCalled();
    });

    it('fails the job when the email cannot be sent, so the queue tries again', async () => {
      await tokenFor({ email: emailOf('down') });
      sendEmail.mockRejectedValue(new Error('SMTP is down'));
      await expect(work(jobs.at(-1)!)).rejects.toThrow(/SMTP is down/);
    });
  });

  it('is sent to exactly one of a person and an address, in the database too', async () => {
    const row = {
      workspaceId: club.id,
      role: 'MEMBER' as const,
      expiresAt: new Date(),
    };
    const tokenHash = hashInvitationToken(run);
    await expect(
      prisma.invitation.create({ data: { ...row, tokenHash } }),
    ).rejects.toThrow(/invitation_addressee_check/);
    await expect(
      prisma.invitation.create({
        data: {
          ...row,
          tokenHash,
          userId: ids.outsider!,
          email: emailOf('outsider'),
        },
      }),
    ).rejects.toThrow(/invitation_addressee_check/);
  });
});
