import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../src/database/prisma.service';

// The database rules on workspace and membership (task-3), checked against the
// real Postgres: needs `npm run services:init` and the migrations applied.
// Each run makes its own institutions and users and deletes them at the end.
describe('Workspace and membership rules (database)', () => {
  let prisma: PrismaService;
  const run = Date.now().toString(36);
  const ids = { users: [] as string[], orgs: [] as string[] };
  let orgId: string;
  let otherOrgId: string;
  let unitId: string;
  let otherUnitId: string;

  const user = async (label: string) => {
    const created = await prisma.user.create({
      data: { email: `${label}-${run}@workspace-test.example` },
    });
    ids.users.push(created.id);
    return created.id;
  };
  const organization = async (label: string) => {
    const created = await prisma.organization.create({
      data: {
        name: `Test ${label} ${run}`,
        shortName: label,
        kind: 'UNIVERSITY',
        status: 'ACTIVE',
      },
    });
    ids.orgs.push(created.id);
    return created.id;
  };
  let slugCount = 0;
  const slug = () => `test-${run}-${++slugCount}`;
  const club = (extra: Record<string, unknown> = {}) =>
    prisma.workspace.create({
      data: {
        slug: slug(),
        name: 'Test club',
        kind: 'CLUB',
        joinPolicy: 'OPEN',
        ...extra,
      },
    });
  const personal = (userId: string, extra: Record<string, unknown> = {}) =>
    prisma.workspace.create({
      data: {
        slug: slug(),
        name: 'Personal library',
        kind: 'PERSONAL',
        joinPolicy: 'INVITE_ONLY',
        personalUserId: userId,
        founderId: userId,
        ...extra,
      },
    });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot()],
      providers: [PrismaService],
    }).compile();
    prisma = moduleRef.get(PrismaService);

    orgId = await organization('A');
    otherOrgId = await organization('B');
    unitId = (
      await prisma.organizationUnit.create({
        data: { organizationId: orgId, kind: 'DEPARTMENT', name: 'Dept A' },
      })
    ).id;
    otherUnitId = (
      await prisma.organizationUnit.create({
        data: {
          organizationId: otherOrgId,
          kind: 'DEPARTMENT',
          name: 'Dept B',
        },
      })
    ).id;
  });

  afterAll(async () => {
    await prisma.workspace.deleteMany({
      where: { slug: { startsWith: `test-${run}-` } },
    });
    await prisma.user.deleteMany({ where: { id: { in: ids.users } } });
    await prisma.organizationUnit.deleteMany({
      where: { organizationId: { in: ids.orgs } },
    });
    await prisma.organization.deleteMany({ where: { id: { in: ids.orgs } } });
    await prisma.$disconnect();
  });

  it('the migration starts with SET lock_timeout', () => {
    const dir = join(__dirname, '../../../packages/database/prisma/migrations');
    const name = readdirSync(dir).find((d) =>
      d.endsWith('_workspace_and_membership'),
    );
    expect(name).toBeDefined();
    const sql = readFileSync(join(dir, name!, 'migration.sql'), 'utf8');
    expect(sql.startsWith("SET lock_timeout = '5s';")).toBe(true);
  });

  describe('workspace', () => {
    it('fills the defaults: AI quota 1000, external AI allowed, no ratings', async () => {
      const created = await club();
      expect(created).toMatchObject({
        aiMonthlyLimit: 1000,
        externalAiBlocked: false,
        ratingCount: 0,
        ratingSum: 0,
        rankScore: 0,
        description: '',
        cadence: '',
        city: null,
      });
    });

    it('refuses a LAB without an organization', async () => {
      await expect(club({ kind: 'LAB' })).rejects.toThrow(
        /workspace_lab_needs_organization_check/,
      );
    });

    it('accepts a LAB in a unit of its own organization', async () => {
      const lab = await club({ kind: 'LAB', organizationId: orgId, unitId });
      expect(lab.unitId).toBe(unitId);
    });

    it('refuses a unit from another organization (the composite key)', async () => {
      await expect(
        club({ kind: 'LAB', organizationId: orgId, unitId: otherUnitId }),
      ).rejects.toThrow(/workspace_unit_fkey/);
    });

    it('refuses a unit without an organization, which the composite key skips', async () => {
      await expect(club({ unitId })).rejects.toThrow(
        /workspace_unit_needs_organization_check/,
      );
    });

    it('allows a club to belong to an institution', async () => {
      const created = await club({ organizationId: orgId });
      expect(created.organizationId).toBe(orgId);
    });

    it.each([
      ['kind', { kind: 'TEAM' }, /workspace_kind_check/],
      ['join policy', { joinPolicy: 'REQUEST' }, /workspace_join_policy_check/],
      [
        'slug with capitals',
        { slug: 'Beirut-Club' },
        /workspace_slug_format_check/,
      ],
      [
        'slug with a space',
        { slug: 'beirut club' },
        /workspace_slug_format_check/,
      ],
      ['blank name', { name: '   ' }, /workspace_name_check/],
      [
        'negative AI quota',
        { aiMonthlyLimit: -1 },
        /workspace_ai_monthly_limit_check/,
      ],
      [
        'rating sum below the count',
        { ratingCount: 2, ratingSum: 1 },
        /workspace_rating_counters_check/,
      ],
      [
        'rating sum above 5 x count',
        { ratingCount: 2, ratingSum: 11 },
        /workspace_rating_counters_check/,
      ],
      ['rank score above 5', { rankScore: 5.1 }, /workspace_rank_score_check/],
    ])('refuses a bad %s', async (_label, extra, constraint) => {
      await expect(club(extra)).rejects.toThrow(constraint);
    });

    it('accepts the rating counters at their limits', async () => {
      const created = await club({
        ratingCount: 2,
        ratingSum: 10,
        rankScore: 5,
      });
      expect(created.ratingSum).toBe(10);
    });

    it('refuses a duplicate slug', async () => {
      const first = await club();
      await expect(club({ slug: first.slug })).rejects.toThrow(
        /workspace_slug_key|Unique constraint/i,
      );
    });
  });

  describe('personal workspace', () => {
    it('allows one per user and refuses a second', async () => {
      const owner = await user('owner');
      await personal(owner);
      await expect(personal(owner)).rejects.toThrow(
        /workspace_personal_user_id_key|Unique constraint/i,
      );
    });

    it('refuses a PERSONAL workspace with no user, and a club tied to a user', async () => {
      await expect(personal(null as unknown as string)).rejects.toThrow(
        /workspace_personal_user_check/,
      );
      const owner = await user('not-personal');
      await expect(club({ personalUserId: owner })).rejects.toThrow(
        /workspace_personal_user_check/,
      );
    });

    it.each([
      ['an institution', 'organization', /workspace_personal_closed_check/],
      [
        'a join policy other than INVITE_ONLY',
        'open',
        /workspace_personal_closed_check/,
      ],
    ])('refuses %s', async (_label, which, constraint) => {
      const owner = await user(`closed-${which}`);
      const extra =
        which === 'organization'
          ? { organizationId: orgId }
          : { joinPolicy: 'OPEN' };
      await expect(personal(owner, extra)).rejects.toThrow(constraint);
    });
  });

  describe('membership', () => {
    it('allows one membership per user and workspace', async () => {
      const workspace = await club();
      const member = await user('member');
      await prisma.membership.create({
        data: { workspaceId: workspace.id, userId: member },
      });
      await expect(
        prisma.membership.create({
          data: { workspaceId: workspace.id, userId: member, role: 'ADMIN' },
        }),
      ).rejects.toThrow(/membership_pkey|Unique constraint/i);
    });

    it('defaults to MEMBER and refuses a role outside the list', async () => {
      const workspace = await club();
      const member = await user('role');
      const created = await prisma.membership.create({
        data: { workspaceId: workspace.id, userId: member },
      });
      expect(created.role).toBe('MEMBER');
      await expect(
        prisma.$executeRaw`UPDATE membership SET role = 'OWNER' WHERE user_id = ${member}::uuid`,
      ).rejects.toThrow(/invalid input value for enum membership_role/);
    });
  });

  describe('deleting', () => {
    it('an account deletes its personal workspace and memberships; the clubs it founded stay', async () => {
      const founder = await user('leaving');
      const own = await personal(founder);
      const founded = await club({ founderId: founder });
      await prisma.membership.create({
        data: { workspaceId: founded.id, userId: founder, role: 'ADMIN' },
      });

      await prisma.user.delete({ where: { id: founder } });

      expect(
        await prisma.workspace.findUnique({ where: { id: own.id } }),
      ).toBeNull();
      expect(
        await prisma.membership.count({ where: { userId: founder } }),
      ).toBe(0);
      const kept = await prisma.workspace.findUnique({
        where: { id: founded.id },
      });
      expect(kept?.founderId).toBeNull();
    });

    it('a workspace deletes its memberships', async () => {
      const workspace = await club();
      const member = await user('gone-with-club');
      await prisma.membership.create({
        data: { workspaceId: workspace.id, userId: member },
      });

      await prisma.workspace.delete({ where: { id: workspace.id } });

      expect(
        await prisma.membership.count({ where: { workspaceId: workspace.id } }),
      ).toBe(0);
    });

    it('a unit that houses a lab cannot be deleted', async () => {
      const lab = await club({ kind: 'LAB', organizationId: orgId, unitId });

      await expect(
        prisma.organizationUnit.delete({ where: { id: unitId } }),
      ).rejects.toThrow(/workspace_unit_fkey/);

      await prisma.workspace.delete({ where: { id: lab.id } });
    });

    it('an organization that owns a lab cannot be deleted', async () => {
      // No units, so only the lab can block the delete
      const bare = await organization('C');
      const lab = await club({ kind: 'LAB', organizationId: bare });

      await expect(
        prisma.organization.delete({ where: { id: bare } }),
      ).rejects.toThrow(/workspace_organization_id_fkey/);

      await prisma.workspace.delete({ where: { id: lab.id } });
    });
  });
});
