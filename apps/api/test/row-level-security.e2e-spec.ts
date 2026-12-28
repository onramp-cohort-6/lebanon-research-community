import { randomUUID } from 'node:crypto';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../src/database/prisma.service';
import { ownerPrisma } from './owner-prisma';

const REFUSED = /row-level security/i;
const NO_PRIVILEGE = /permission denied/i;

// Row-level security (task-26) against the real Postgres, as the restricted
// cedar_app role the API connects as: docs/row-level-security.md. Fixtures
// are written as the owner (ownerPrisma); every assertion about what the app
// sees or may write goes through the app's PrismaService. Needs
// `npm run services:init`, the migrations and `npm run db:app-role`.
describe('Row-level security (database)', () => {
  let prisma: PrismaService;
  // Random, so another suite starting in the same millisecond cannot clash
  const run = randomUUID().slice(0, 8);
  const label = (name: string) => `rls-${run}-${name}`;
  let admin: string; // ADMIN of club A
  let member: string; // MEMBER of club A
  let outsider: string; // in no club
  let clubA: string; // APPROVAL_REQUIRED
  let clubB: string; // OPEN

  const user = async (name: string) =>
    (
      await ownerPrisma().user.create({
        data: { email: `${name}-${run}@rls-test.example` },
      })
    ).id;
  const club = async (name: string, joinPolicy: string) =>
    (
      await ownerPrisma().workspace.create({
        data: {
          slug: `test-${run}-${name}`,
          name: `RLS club ${name}`,
          kind: 'CLUB',
          joinPolicy,
        },
      })
    ).id;
  const aiRow = (name: string, extra: Record<string, unknown> = {}) => ({
    feature: 'DIGEST',
    model: 'test-model',
    promptVersion: label(name),
    inputTokens: 1,
    outputTokens: 1,
    costMicros: 1n,
    latencyMs: 1,
    status: 'OK' as const,
    ...extra,
  });
  const auditRow = (extra: Record<string, unknown>) => ({
    action: 'ACHIEVEMENT_VERIFIED',
    detail: { run },
    ...extra,
  });

  /** One transaction with the scope set the way forWorkspace sets it. */
  const scoped = <T>(
    workspaceId: string | null,
    userId: string | null,
    work: (tx: Omit<PrismaService, '$transaction'>) => Promise<T>,
  ) =>
    prisma.$transaction(async (tx) => {
      if (workspaceId) {
        await tx.$executeRaw`SELECT set_config('app.workspace_id', ${workspaceId}, true)`;
      }
      if (userId) {
        await tx.$executeRaw`SELECT set_config('app.user_id', ${userId}, true)`;
      }
      return work(tx as unknown as Omit<PrismaService, '$transaction'>);
    });

  /** The labels of this run's ai_run rows that a scope can see. */
  const visibleAiRuns = (workspaceId: string | null, userId: string | null) =>
    scoped(workspaceId, userId, async (tx) =>
      (
        await tx.aiRun.findMany({
          where: { promptVersion: { startsWith: label('') } },
          select: { promptVersion: true },
        })
      )
        .map((r) => r.promptVersion.replace(label(''), ''))
        .sort(),
    );
  const visibleAudit = (workspaceId: string | null, userId: string | null) =>
    scoped(
      workspaceId,
      userId,
      async (tx) =>
        (
          await tx.auditLog.findMany({
            where: { detail: { path: ['run'], equals: run } },
            select: { workspaceId: true, actorId: true },
          })
        ).length,
    );

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot()],
      providers: [PrismaService],
    }).compile();
    prisma = moduleRef.get(PrismaService);

    admin = await user('admin');
    member = await user('member');
    outsider = await user('outsider');
    clubA = await club('a', 'APPROVAL_REQUIRED');
    clubB = await club('b', 'OPEN');
    await ownerPrisma().membership.createMany({
      data: [
        { workspaceId: clubA, userId: admin, role: 'ADMIN' },
        { workspaceId: clubA, userId: member, role: 'MEMBER' },
      ],
    });
    await ownerPrisma().aiRun.createMany({
      data: [
        aiRow('A', { workspaceId: clubA, userId: member }),
        aiRow('B', { workspaceId: clubB }),
        aiRow('mine', { userId: member }),
        aiRow('system'),
      ],
    });
    await ownerPrisma().auditLog.createMany({
      data: [
        auditRow({ workspaceId: clubA, actorId: admin }),
        auditRow({ workspaceId: clubB }),
        auditRow({ actorId: admin }),
      ],
    });
  });

  afterAll(async () => {
    const owner = ownerPrisma();
    await owner.aiRun.deleteMany({
      where: { promptVersion: { startsWith: label('') } },
    });
    await owner.auditLog.deleteMany({
      where: { detail: { path: ['run'], equals: run } },
    });
    await owner.workspace.deleteMany({
      where: { slug: { startsWith: `test-${run}-` } },
    });
    await owner.user.deleteMany({
      where: { id: { in: [admin, member, outsider] } },
    });
    await owner.$disconnect();
    await prisma.$disconnect();
  });

  it('connects as cedar_app, which is not a superuser and cannot bypass RLS', async () => {
    const [me] = await prisma.$queryRaw<
      { current_user: string; rolsuper: boolean; rolbypassrls: boolean }[]
    >`SELECT current_user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`;
    expect(me).toEqual({
      current_user: 'cedar_app',
      rolsuper: false,
      rolbypassrls: false,
    });
  });

  describe('with no scope', () => {
    it("shows no club's ai_run or audit_log rows", async () => {
      const aiRuns = await visibleAiRuns(null, null);
      expect(aiRuns).not.toContain('A');
      expect(aiRuns).not.toContain('B');
      expect(await visibleAudit(null, null)).toBe(0);
    });

    it('refuses to write an ai_run or audit_log row for a club', async () => {
      await expect(
        scoped(null, null, (tx) =>
          tx.aiRun.createMany({ data: [aiRow('x', { workspaceId: clubA })] }),
        ),
      ).rejects.toThrow(REFUSED);
      await expect(
        scoped(null, null, (tx) =>
          tx.auditLog.createMany({ data: [auditRow({ workspaceId: clubA })] }),
        ),
      ).rejects.toThrow(REFUSED);
    });

    it('refuses to add a membership, and shows memberships (public by design)', async () => {
      await expect(
        scoped(null, null, (tx) =>
          tx.membership.create({
            data: { workspaceId: clubB, userId: outsider, role: 'MEMBER' },
          }),
        ),
      ).rejects.toThrow(REFUSED);
      const rows = await scoped(null, null, (tx) =>
        tx.membership.findMany({ where: { workspaceId: clubA } }),
      );
      expect(rows).toHaveLength(2);
    });
  });

  describe("scoped to club A as A's member", () => {
    it("sees A's rows and not B's", async () => {
      const aiRuns = await visibleAiRuns(clubA, member);
      expect(aiRuns).toContain('A');
      expect(aiRuns).not.toContain('B');
      expect(await visibleAudit(clubA, member)).toBe(1);
    });

    it('refuses to write a row for club B', async () => {
      await expect(
        scoped(clubA, member, (tx) =>
          tx.aiRun.createMany({ data: [aiRow('x', { workspaceId: clubB })] }),
        ),
      ).rejects.toThrow(REFUSED);
      await expect(
        scoped(clubA, member, (tx) =>
          tx.auditLog.createMany({ data: [auditRow({ workspaceId: clubB })] }),
        ),
      ).rejects.toThrow(REFUSED);
    });
  });

  describe('scoped to club A as someone who is not a member', () => {
    it('sees nothing of A', async () => {
      const aiRuns = await visibleAiRuns(clubA, outsider);
      expect(aiRuns).not.toContain('A');
      expect(await visibleAudit(clubA, outsider)).toBe(0);
    });

    it('cannot write a row for A', async () => {
      await expect(
        scoped(clubA, outsider, (tx) =>
          tx.aiRun.createMany({ data: [aiRow('x', { workspaceId: clubA })] }),
        ),
      ).rejects.toThrow(REFUSED);
    });
  });

  describe('membership writes', () => {
    const join = (
      workspaceId: string,
      userId: string,
      role: 'MEMBER' | 'ADMIN' = 'MEMBER',
    ) =>
      scoped(workspaceId, userId, (tx) =>
        tx.membership.create({ data: { workspaceId, userId, role } }),
      );
    const leave = (workspaceId: string, userId: string) =>
      ownerPrisma().membership.deleteMany({ where: { workspaceId, userId } });

    it('lets a newcomer join an OPEN club, and refuses an APPROVAL_REQUIRED one', async () => {
      await expect(join(clubA, outsider)).rejects.toThrow(REFUSED);
      await expect(join(clubB, outsider)).resolves.toMatchObject({
        role: 'MEMBER',
      });
      await leave(clubB, outsider);
    });

    it('refuses to join an OPEN club as ADMIN, unless the user founded it', async () => {
      await expect(join(clubB, outsider, 'ADMIN')).rejects.toThrow(REFUSED);
      await ownerPrisma().workspace.update({
        where: { id: clubB },
        data: { founderId: outsider },
      });
      await expect(join(clubB, outsider, 'ADMIN')).resolves.toMatchObject({
        role: 'ADMIN',
      });
      await leave(clubB, outsider);
      // Only as the first member of a new club: once the club has members, a
      // founder who was removed cannot make themselves ADMIN again
      await ownerPrisma().membership.create({
        data: { workspaceId: clubB, userId: member, role: 'MEMBER' },
      });
      await expect(join(clubB, outsider, 'ADMIN')).rejects.toThrow(REFUSED);
      await leave(clubB, member);
      await ownerPrisma().workspace.update({
        where: { id: clubB },
        data: { founderId: null },
      });
    });

    it('does not let a MEMBER add someone, change a role or remove another member', async () => {
      await expect(
        scoped(clubA, member, (tx) =>
          tx.membership.create({
            data: { workspaceId: clubA, userId: outsider, role: 'MEMBER' },
          }),
        ),
      ).rejects.toThrow(REFUSED);
      const updated = await scoped(clubA, member, (tx) =>
        tx.membership.updateMany({
          where: { workspaceId: clubA, userId: member },
          data: { role: 'ADMIN' },
        }),
      );
      expect(updated.count).toBe(0);
      const removed = await scoped(clubA, member, (tx) =>
        tx.membership.deleteMany({
          where: { workspaceId: clubA, userId: admin },
        }),
      );
      expect(removed.count).toBe(0);
    });

    it('lets an ADMIN add someone, change a role and remove a member', async () => {
      await scoped(clubA, admin, (tx) =>
        tx.membership.create({
          data: { workspaceId: clubA, userId: outsider, role: 'MEMBER' },
        }),
      );
      const updated = await scoped(clubA, admin, (tx) =>
        tx.membership.updateMany({
          where: { workspaceId: clubA, userId: outsider },
          data: { role: 'ADMIN' },
        }),
      );
      expect(updated.count).toBe(1);
      const removed = await scoped(clubA, admin, (tx) =>
        tx.membership.deleteMany({
          where: { workspaceId: clubA, userId: outsider },
        }),
      );
      expect(removed.count).toBe(1);
    });

    it('lets a member remove themselves', async () => {
      const removed = await scoped(clubA, member, (tx) =>
        tx.membership.deleteMany({
          where: { workspaceId: clubA, userId: member },
        }),
      );
      expect(removed.count).toBe(1);
      await ownerPrisma().membership.create({
        data: { workspaceId: clubA, userId: member, role: 'MEMBER' },
      });
    });
  });

  describe('rows with no workspace', () => {
    it('can be inserted outside a scope, but not read back by create (RETURNING is checked against the SELECT policy)', async () => {
      await expect(
        prisma.auditLog.create({ data: auditRow({ actorId: admin }) }),
      ).rejects.toThrow(REFUSED);
      await expect(
        prisma.aiRun.create({ data: aiRow('u', { userId: member }) }),
      ).rejects.toThrow(REFUSED);
      await expect(
        prisma.aiRun.createMany({ data: [aiRow('plain', { userId: member })] }),
      ).resolves.toEqual({ count: 1 });
    });

    it('are written through forUser, which returns the row', async () => {
      const audit = await prisma.forUser(admin, (tx) =>
        tx.auditLog.create({ data: auditRow({ actorId: admin }) }),
      );
      expect(audit).toMatchObject({ actorId: admin, workspaceId: null });
      const ai = await prisma.forUser(member, (tx) =>
        tx.aiRun.create({ data: aiRow('forUser', { userId: member }) }),
      );
      expect(ai).toMatchObject({ userId: member, workspaceId: null });
    });

    it('show an audit row to its actor and to nobody else', async () => {
      const seen = (userId: string) =>
        prisma.forUser(userId, (tx) =>
          tx.auditLog.count({
            where: {
              workspaceId: null,
              detail: { path: ['run'], equals: run },
            },
          }),
        );
      expect(await seen(admin)).toBeGreaterThan(0);
      expect(await seen(member)).toBe(0);
    });

    it("show an ai_run row to its own user only, and a system call's row to everyone", async () => {
      expect(await visibleAiRuns(null, member)).toEqual(
        expect.arrayContaining(['mine', 'system']),
      );
      const others = await visibleAiRuns(null, outsider);
      expect(others).toContain('system');
      expect(others).not.toContain('mine');
      expect(await visibleAiRuns(null, null)).toEqual(
        expect.arrayContaining(['system']),
      );
      expect(await visibleAiRuns(null, null)).not.toContain('mine');
    });
  });

  describe('the club tables (join_request, workspace_paper, club_session, club_rating, stored_file)', () => {
    const owner = () => ownerPrisma();
    let paperId: string;
    let pdfA: string; // a paper PDF of club A, uploaded by its admin
    let avatar: string; // the outsider's avatar
    let ownFile: string; // a file of the outsider with no workspace

    beforeAll(async () => {
      paperId = (
        await owner().paper.create({
          data: { doi: `10.5555/rls-${run}`, title: label('paper') },
        })
      ).id;
      await owner().workspacePaper.createMany({
        data: [
          { workspaceId: clubA, paperId },
          { workspaceId: clubB, paperId },
        ],
      });
      const soon = new Date(Date.now() + 86_400_000);
      await owner().clubSession.createMany({
        data: [
          {
            workspaceId: clubA,
            title: label('session-A'),
            startsAt: soon,
            location: 'Room 1',
          },
          {
            workspaceId: clubB,
            title: label('session-B'),
            startsAt: soon,
            location: 'Room 1',
          },
        ],
      });
      await owner().clubRating.createMany({
        data: [
          { workspaceId: clubA, userId: member, stars: 4 },
          { workspaceId: clubA, userId: admin, stars: 2 },
        ],
      });
      await owner().joinRequest.create({
        data: { workspaceId: clubA, userId: outsider, status: 'PENDING' },
      });
      const file = (
        ownerId: string,
        purpose: string,
        workspaceId: string | null,
      ) =>
        owner().storedFile.create({
          data: {
            ownerId,
            purpose,
            workspaceId,
            status: 'READY',
            uploadedAt: new Date(),
            objectKey: `rls/${run}/${randomUUID()}`,
            contentType: purpose === 'AVATAR' ? 'image/png' : 'application/pdf',
            sizeBytes: 1,
            originalName: label(purpose),
          },
        });
      pdfA = (await file(admin, 'PAPER_PDF', clubA)).id;
      avatar = (await file(outsider, 'AVATAR', null)).id;
      ownFile = (await file(outsider, 'POST_ATTACHMENT', null)).id;
    });

    afterAll(async () => {
      // Club rows go with the clubs (outer afterAll); the catalog paper and
      // the files are deleted here
      await owner().storedFile.deleteMany({
        where: { id: { in: [pdfA, avatar, ownFile] } },
      });
      await owner().workspacePaper.deleteMany({ where: { paperId } });
      await owner().paper.deleteMany({ where: { id: paperId } });
    });

    const counts = (workspaceId: string | null, userId: string | null) =>
      scoped(workspaceId, userId, async (tx) => ({
        papers: await tx.workspacePaper.count({ where: { paperId } }),
        sessions: await tx.clubSession.count({
          where: { title: { startsWith: label('session') } },
        }),
        ratings: await tx.clubRating.count({
          where: { workspaceId: { in: [clubA, clubB] } },
        }),
        requests: await tx.joinRequest.count({
          where: { workspaceId: { in: [clubA, clubB] } },
        }),
      }));

    it('shows none of their club rows with no scope', async () => {
      expect(await counts(null, null)).toEqual({
        papers: 0,
        sessions: 0,
        ratings: 0,
        requests: 0,
      });
    });

    it("shows a member only their club's papers and sessions, and only their own rating", async () => {
      expect(await counts(clubA, member)).toEqual({
        papers: 1,
        sessions: 1,
        ratings: 1,
        requests: 0,
      });
    });

    it('shows nothing of a club to someone who is not a member, except their own join request', async () => {
      expect(await counts(clubA, outsider)).toEqual({
        papers: 0,
        sessions: 0,
        ratings: 0,
        requests: 1,
      });
    });

    it('shows an ADMIN the join requests, and a MEMBER none of them', async () => {
      expect((await counts(clubA, admin)).requests).toBe(1);
      expect((await counts(clubA, member)).requests).toBe(0);
    });

    it("refuses writes to another club's tables", async () => {
      await expect(
        scoped(clubA, member, (tx) =>
          tx.clubSession.createMany({
            data: [
              {
                workspaceId: clubB,
                title: label('x'),
                startsAt: new Date(Date.now() + 86_400_000),
                location: 'Room 1',
              },
            ],
          }),
        ),
      ).rejects.toThrow(REFUSED);
      await expect(
        scoped(clubA, member, (tx) =>
          tx.workspacePaper.createMany({
            data: [{ workspaceId: clubB, paperId }],
          }),
        ),
      ).rejects.toThrow(REFUSED);
      await expect(
        scoped(clubA, member, (tx) =>
          tx.clubRating.createMany({
            data: [{ workspaceId: clubB, userId: member, stars: 5 }],
          }),
        ),
      ).rejects.toThrow(REFUSED);
    });

    it("refuses a rating or a join request written in someone else's name", async () => {
      await expect(
        scoped(clubA, admin, (tx) =>
          tx.clubRating.updateMany({
            where: { workspaceId: clubA, userId: member },
            data: { stars: 1 },
          }),
        ),
      ).resolves.toEqual({ count: 0 });
      await expect(
        scoped(clubA, member, (tx) =>
          tx.joinRequest.createMany({
            data: [{ workspaceId: clubA, userId: admin, status: 'PENDING' }],
          }),
        ),
      ).rejects.toThrow(REFUSED);
    });

    it("lists a user's sessions across their clubs in forUser (GET /me/sessions)", async () => {
      const titles = (userId: string) =>
        prisma.forUser(userId, async (tx) =>
          (
            await tx.clubSession.findMany({
              where: { title: { startsWith: label('session') } },
              select: { title: true },
            })
          ).map((row) => row.title),
        );
      expect(await titles(member)).toEqual([label('session-A')]);
      expect(await titles(outsider)).toEqual([]);
    });

    it("shows a club's paper PDF to its members and its uploader only, by id", async () => {
      const sees = (userId: string | null, id: string) =>
        scoped(null, userId, async (tx) =>
          Boolean(await tx.storedFile.findFirst({ where: { id } })),
        );
      expect(await sees(member, pdfA)).toBe(true);
      expect(await sees(admin, pdfA)).toBe(true);
      expect(await sees(outsider, pdfA)).toBe(false);
      expect(await sees(null, pdfA)).toBe(false);
    });

    it('shows an avatar to anyone, and a file with no workspace to its owner only', async () => {
      const sees = (userId: string | null, id: string) =>
        scoped(null, userId, async (tx) =>
          Boolean(await tx.storedFile.findFirst({ where: { id } })),
        );
      expect(await sees(null, avatar)).toBe(true);
      expect(await sees(member, ownFile)).toBe(false);
      expect(await sees(outsider, ownFile)).toBe(true);
    });

    it("refuses a file uploaded into a club the owner is not in, or in someone else's name", async () => {
      const upload = (ownerId: string, workspaceId: string | null) => ({
        ownerId,
        purpose: 'PAPER_PDF',
        workspaceId,
        objectKey: `rls/${run}/${randomUUID()}`,
        contentType: 'application/pdf',
        sizeBytes: 1,
        originalName: label('refused'),
      });
      await expect(
        prisma.forUser(outsider, (tx) =>
          tx.storedFile.createMany({ data: [upload(outsider, clubA)] }),
        ),
      ).rejects.toThrow(REFUSED);
      await expect(
        prisma.forUser(member, (tx) =>
          tx.storedFile.createMany({ data: [upload(admin, clubA)] }),
        ),
      ).rejects.toThrow(REFUSED);
    });

    it('gives the system jobs totals and file lists through their functions only', async () => {
      const [totals] = await prisma.$queryRaw<
        { rating_count: number; rating_sum: number }[]
      >`SELECT rating_count, rating_sum FROM app.club_rating_totals(ARRAY[${clubA}::uuid])`;
      expect(totals).toEqual({ rating_count: 2, rating_sum: 6 });
      await expect(
        prisma.$queryRaw`SELECT * FROM app.abandoned_files(now(), 1)`,
      ).resolves.toBeInstanceOf(Array);
    });
  });

  describe('invitation (task-14)', () => {
    const inAWeek = () => new Date(Date.now() + 7 * 86_400_000);
    const row = (name: string, extra: Record<string, unknown>) => ({
      workspaceId: clubA,
      role: 'MEMBER' as const,
      tokenHash: label(name),
      expiresAt: inAWeek(),
      ...extra,
    });
    const seen = (workspaceId: string | null, userId: string | null) =>
      scoped(workspaceId, userId, async (tx) =>
        (
          await tx.invitation.findMany({
            where: { tokenHash: { startsWith: label('') } },
            select: { tokenHash: true },
          })
        )
          .map((i) => i.tokenHash.replace(label(''), ''))
          .sort(),
      );
    const joinAs = (role: 'MEMBER' | 'MODERATOR' | 'ADMIN') =>
      scoped(clubA, outsider, (tx) =>
        tx.membership.createMany({
          data: [{ workspaceId: clubA, userId: outsider, role }],
        }),
      );

    beforeEach(async () => {
      await ownerPrisma().invitation.createMany({
        data: [
          row('to-outsider', { userId: outsider, role: 'MODERATOR' }),
          row('to-address', { email: `someone-${run}@rls-test.example` }),
        ],
      });
    });
    afterEach(async () => {
      await ownerPrisma().invitation.deleteMany({
        where: { workspaceId: clubA },
      });
      await ownerPrisma().membership.deleteMany({
        where: { workspaceId: clubA, userId: outsider },
      });
    });

    it('shows an ADMIN the club’s, the invited person their own, and anyone else none', async () => {
      expect(await seen(clubA, admin)).toEqual(['to-address', 'to-outsider']);
      expect(await seen(null, outsider)).toEqual(['to-outsider']);
      expect(await seen(clubA, member)).toEqual([]);
      expect(await seen(clubB, admin)).toEqual([]);
      expect(await seen(null, null)).toEqual([]);
    });

    it('shows an address its own by the account’s email', async () => {
      await ownerPrisma().invitation.createMany({
        data: [row('to-member', { email: `member-${run}@rls-test.example` })],
      });
      expect(await seen(null, member)).toEqual(['to-member']);
    });

    it('lets the invited person join an APPROVAL_REQUIRED club, only with the role offered', async () => {
      await expect(joinAs('ADMIN')).rejects.toThrow(REFUSED);
      await expect(joinAs('MEMBER')).rejects.toThrow(REFUSED);
      await expect(joinAs('MODERATOR')).resolves.toEqual({ count: 1 });
    });

    it.each([
      ['expired', { expiresAt: new Date(0) }],
      ['used', { acceptedAt: new Date() }],
    ])(
      'does not let them in with an invitation that is %s',
      async (_, data) => {
        await ownerPrisma().invitation.updateMany({
          where: { tokenHash: label('to-outsider') },
          data,
        });
        await expect(joinAs('MODERATOR')).rejects.toThrow(REFUSED);
      },
    );

    it('is sent by an ADMIN only', async () => {
      const send = (userId: string) =>
        scoped(clubA, userId, (tx) =>
          tx.invitation.createMany({
            data: [
              row(`by-${userId}`, { email: `x-${userId}@rls-test.example` }),
            ],
          }),
        );
      await expect(send(member)).rejects.toThrow(REFUSED);
      await expect(send(outsider)).rejects.toThrow(REFUSED);
      await expect(send(admin)).resolves.toEqual({ count: 1 });
    });

    it('is accepted by the invited person only, who cannot change it and keep it open', async () => {
      const change = (userId: string, data: Record<string, unknown>) =>
        scoped(clubA, userId, (tx) =>
          tx.invitation.updateMany({
            where: { tokenHash: label('to-outsider') },
            data,
          }),
        );
      // Nobody may write what was offered, not even together with the answer
      for (const data of [
        { role: 'ADMIN' },
        { role: 'ADMIN', acceptedAt: new Date() },
        { expiresAt: inAWeek(), acceptedAt: new Date() },
      ]) {
        await expect(change(outsider, data)).rejects.toThrow(NO_PRIVILEGE);
        await expect(change(admin, data)).rejects.toThrow(NO_PRIVILEGE);
      }
      await expect(change(outsider, { acceptedAt: null })).rejects.toThrow(
        REFUSED,
      );
      await expect(change(admin, { acceptedAt: new Date() })).resolves.toEqual({
        count: 0,
      });
      await expect(
        change(outsider, { acceptedAt: new Date() }),
      ).resolves.toEqual({ count: 1 });
    });
  });

  describe('post (task-41)', () => {
    const body = label('post');
    let publicPost: string;
    let clubPost: string;
    const row = (extra: Record<string, unknown>) => ({
      category: 'DISCUSSION',
      visibility: 'PUBLIC',
      body,
      ...extra,
    });
    const visible = (workspaceId: string | null, userId: string | null) =>
      scoped(workspaceId, userId, async (tx) =>
        (await tx.post.findMany({ where: { body }, select: { id: true } })).map(
          (p) => p.id,
        ),
      );

    beforeAll(async () => {
      publicPost = (
        await ownerPrisma().post.create({ data: row({ authorUserId: admin }) })
      ).id;
      clubPost = (
        await ownerPrisma().post.create({
          data: row({
            authorUserId: admin,
            visibility: 'WORKSPACE',
            workspaceId: clubA,
          }),
        })
      ).id;
    });

    it('shows a club post to the club’s members only, and a public one to anyone', async () => {
      expect((await visible(null, member)).sort()).toEqual(
        [publicPost, clubPost].sort(),
      );
      expect(await visible(null, outsider)).toEqual([publicPost]);
      expect(await visible(clubA, outsider)).toEqual([publicPost]);
      expect(await visible(null, null)).toEqual([publicPost]);
    });

    it("refuses a post in someone else's name, in another club, or as an institution", async () => {
      const organization = await ownerPrisma().organization.create({
        data: {
          name: label('org'),
          shortName: label('org'),
          kind: 'UNIVERSITY',
          status: 'ACTIVE',
        },
      });
      const attempts: [string | null, Record<string, unknown>][] = [
        [null, { authorUserId: admin }],
        [null, { authorOrganizationId: organization.id }],
        [
          clubB,
          { authorUserId: member, visibility: 'WORKSPACE', workspaceId: clubB },
        ],
        // A member, but with no club in scope
        [
          null,
          { authorUserId: member, visibility: 'WORKSPACE', workspaceId: clubA },
        ],
      ];
      for (const [scope, extra] of attempts) {
        await expect(
          scoped(scope, member, (tx) => tx.post.create({ data: row(extra) })),
        ).rejects.toThrow(REFUSED);
      }
      await ownerPrisma().organization.delete({
        where: { id: organization.id },
      });
    });

    it('is changed by nobody and deleted by its author only', async () => {
      const count = (userId: string, work: 'updateMany' | 'deleteMany') =>
        scoped(null, userId, async (tx) =>
          work === 'updateMany'
            ? tx.post.updateMany({
                where: { id: publicPost },
                data: { category: 'EVENT' },
              })
            : tx.post.deleteMany({ where: { id: publicPost } }),
        );
      expect(await count(admin, 'updateMany')).toEqual({ count: 0 });
      expect(await count(member, 'deleteMany')).toEqual({ count: 0 });
      expect(await count(admin, 'deleteMany')).toEqual({ count: 1 });
    });

    it("lets a club's admin delete a member's club post, in the club's scope only", async () => {
      const mine = (
        await ownerPrisma().post.create({
          data: row({
            authorUserId: member,
            visibility: 'WORKSPACE',
            workspaceId: clubA,
          }),
        })
      ).id;
      const remove = (scope: string | null, userId: string) =>
        scoped(scope, userId, (tx) =>
          tx.post.deleteMany({ where: { id: mine } }),
        );
      expect(await remove(null, admin)).toEqual({ count: 0 }); // no club in scope
      expect(await remove(clubB, admin)).toEqual({ count: 0 });
      expect(await remove(clubA, outsider)).toEqual({ count: 0 });
      expect(await remove(clubA, admin)).toEqual({ count: 1 });
    });

    it('lets an author who left the club still read their post', async () => {
      const key = { workspaceId: clubA, userId: member };
      const mine = (
        await ownerPrisma().post.create({
          data: row({
            authorUserId: member,
            visibility: 'WORKSPACE',
            workspaceId: clubA,
          }),
        })
      ).id;
      await ownerPrisma().membership.delete({
        where: { workspaceId_userId: key },
      });
      try {
        expect(await visible(null, member)).toContain(mine);
        expect(await visible(null, outsider)).not.toContain(mine);
      } finally {
        await ownerPrisma().membership.create({
          data: { ...key, role: 'MEMBER' },
        });
        await ownerPrisma().post.delete({ where: { id: mine } });
      }
    });
  });

  describe('post_comment, post_reaction and saved_post (task-59, task-108)', () => {
    let clubPost: string;
    const seen = (userId: string) =>
      scoped(null, userId, async (tx) => ({
        comments: await tx.postComment.count({ where: { postId: clubPost } }),
        reactions: await tx.postReaction.count({ where: { postId: clubPost } }),
        saves: await tx.savedPost.count({ where: { postId: clubPost } }),
      }));

    beforeAll(async () => {
      const mine = { userId: admin };
      clubPost = (
        await ownerPrisma().post.create({
          data: {
            authorUserId: admin,
            category: 'DISCUSSION',
            visibility: 'WORKSPACE',
            workspaceId: clubA,
            body: label('engagement'),
            comments: { create: { ...mine, body: 'x' } },
            reactions: { create: { ...mine, type: 'LIKE' } },
            saves: { create: mine },
          },
        })
      ).id;
    });

    it('are read by whoever has the post in their feed, except a save: its owner only', async () => {
      expect(await seen(admin)).toEqual({
        comments: 1,
        reactions: 1,
        saves: 1,
      });
      expect(await seen(member)).toEqual({
        comments: 1,
        reactions: 1,
        saves: 0,
      });
      expect(await seen(outsider)).toEqual({
        comments: 0,
        reactions: 0,
        saves: 0,
      });
    });

    it('are closed to an author who left the club, who still reads the post', async () => {
      const key = { workspaceId: clubA, userId: admin };
      await ownerPrisma().membership.delete({
        where: { workspaceId_userId: key },
      });
      try {
        expect(await seen(admin)).toEqual({
          comments: 0,
          reactions: 0,
          saves: 1,
        });
        await expect(
          scoped(null, admin, (tx) =>
            tx.postComment.createMany({
              data: { postId: clubPost, userId: admin, body: 'y' },
            }),
          ),
        ).rejects.toThrow(REFUSED);
      } finally {
        await ownerPrisma().membership.create({
          data: { ...key, role: 'ADMIN' },
        });
      }
    });

    it("are written on a post you can read, in no one else's name", async () => {
      const attempts: [string, string][] = [
        [outsider, outsider], // cannot read the post
        [member, admin], // someone else's name
      ];
      for (const [actor, userId] of attempts) {
        const row = { postId: clubPost, userId };
        await expect(
          scoped(null, actor, (tx) =>
            tx.postComment.createMany({ data: { ...row, body: 'y' } }),
          ),
        ).rejects.toThrow(REFUSED);
        await expect(
          scoped(null, actor, (tx) =>
            tx.postReaction.createMany({ data: { ...row, type: 'LIKE' } }),
          ),
        ).rejects.toThrow(REFUSED);
        await expect(
          scoped(null, actor, (tx) => tx.savedPost.createMany({ data: row })),
        ).rejects.toThrow(REFUSED);
      }
    });

    it('are changed and removed by their owner only', async () => {
      const where = { postId: clubPost };
      const none = await scoped(null, member, async (tx) => [
        await tx.postComment.updateMany({ where, data: { body: 'z' } }),
        await tx.postReaction.updateMany({
          where,
          data: { type: 'CONGRATULATE' },
        }),
        await tx.postReaction.deleteMany({ where }),
        await tx.savedPost.deleteMany({ where }),
      ]);
      expect(none).toEqual(Array(4).fill({ count: 0 }));
      const own = await scoped(null, admin, (tx) =>
        tx.postReaction.deleteMany({ where }),
      );
      expect(own).toEqual({ count: 1 });
    });
  });

  it('has forced RLS and a policy on every table with a workspace_id column', async () => {
    const tables = await prisma.$queryRaw<
      {
        table: string;
        enabled: boolean;
        forced: boolean;
        policies: number;
      }[]
    >`
      SELECT n.nspname || '.' || c.relname AS "table",
             c.relrowsecurity AS enabled,
             c.relforcerowsecurity AS forced,
             (SELECT count(*)::int FROM pg_policies p
               WHERE p.schemaname = n.nspname AND p.tablename = c.relname) AS policies
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_attribute a ON a.attrelid = c.oid
       AND a.attname = 'workspace_id' AND NOT a.attisdropped
      WHERE c.relkind = 'r' AND n.nspname IN ('public', 'private')
      ORDER BY 1`;
    expect(tables.length).toBeGreaterThan(0);
    for (const t of tables) {
      if (!t.enabled || !t.forced || t.policies === 0) {
        throw new Error(
          `${t.table} has a workspace_id column but no forced row-level security with a policy: add its RLS policies (docs/row-level-security.md)`,
        );
      }
    }
  });
});
