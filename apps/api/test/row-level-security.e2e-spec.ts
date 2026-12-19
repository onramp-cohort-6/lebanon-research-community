import { randomUUID } from 'node:crypto';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../src/database/prisma.service';
import { ownerPrisma } from './owner-prisma';

const REFUSED = /row-level security/i;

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
