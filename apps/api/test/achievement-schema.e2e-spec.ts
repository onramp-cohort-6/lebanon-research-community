import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../src/database/prisma.service';
import { ownerPrisma } from './owner-prisma';

// The database rules on achievement and audit_log (task-12), checked against
// the real Postgres: needs `npm run services:init` and the migrations applied.
// Each run makes its own institutions and users and deletes them at the end.
describe('Achievement and audit log rules (database)', () => {
  let prisma: PrismaService;
  const run = Date.now().toString(36);
  const orgs: string[] = [];
  // Unset until created: teardown deletes the owner's rows only once it exists
  let owner: string;
  let aub: string;
  let cs: string;
  let lauUnit: string;

  const organization = async (label: string) => {
    const created = await prisma.organization.create({
      data: {
        name: `Test ${label} ${run}`,
        shortName: label,
        kind: 'UNIVERSITY',
        status: 'ACTIVE',
      },
    });
    orgs.push(created.id);
    return created.id;
  };
  const unit = async (organizationId: string, name: string) =>
    (
      await prisma.organizationUnit.create({
        data: { organizationId, kind: 'DEPARTMENT', name },
      })
    ).id;
  const row = (extra: Record<string, unknown>) =>
    prisma.achievement.create({
      data: {
        userId: owner,
        type: 'AWARD',
        title: 'A database rule',
        year: 2024,
        ...extra,
      },
    });
  // An entry the owner has asked an organization to verify
  const asked = () => ({ organizationId: aub, submittedAt: new Date() });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot()],
      providers: [PrismaService],
    }).compile();
    prisma = moduleRef.get(PrismaService);
    owner = (
      await prisma.user.create({
        data: { email: `owner-${run}@achievement-schema.example` },
      })
    ).id;
    aub = await organization('AUB');
    const lau = await organization('LAU');
    cs = await unit(aub, 'Computer Science');
    lauUnit = await unit(lau, 'Biology');
  });

  afterAll(async () => {
    if (!prisma) return;
    try {
      // Prisma drops an undefined filter, so an unset owner would match every
      // row: the owner's rows are deleted only once the owner exists
      if (owner) {
        await prisma.achievement.deleteMany({ where: { userId: owner } });
        await ownerPrisma().auditLog.deleteMany({
          where: { actorId: owner },
        });
        await prisma.user.delete({ where: { id: owner } });
      }
      await prisma.organizationUnit.deleteMany({
        where: { organizationId: { in: orgs } },
      });
      await prisma.organization.deleteMany({ where: { id: { in: orgs } } });
    } finally {
      await ownerPrisma().$disconnect();
      await prisma.$disconnect();
    }
  });

  it('accepts a self-reported entry, a unit of its organization, and every decided state', async () => {
    await expect(row({})).resolves.toBeDefined();
    await expect(
      row({ organizationId: aub, unitId: cs }),
    ).resolves.toBeDefined();
    await expect(row({ ...asked(), status: 'PENDING' })).resolves.toBeDefined();
    const reviewedAt = new Date();
    await expect(
      row({ ...asked(), status: 'VERIFIED', reviewedAt }),
    ).resolves.toBeDefined();
    await expect(
      row({
        ...asked(),
        status: 'REJECTED',
        reviewedAt,
        rejectionReason: 'No DOI',
      }),
    ).resolves.toBeDefined();
  });

  it('refuses a unit without its organization', () =>
    expect(row({ unitId: cs })).rejects.toThrow(
      /achievement_unit_needs_organization_check/,
    ));

  it('refuses a unit of another organization', () =>
    expect(row({ organizationId: aub, unitId: lauUnit })).rejects.toThrow(
      /achievement_unit_fkey/,
    ));

  it('refuses an asked entry with no organization or no submission time', async () => {
    await expect(
      row({ status: 'PENDING', submittedAt: new Date() }),
    ).rejects.toThrow(/achievement_asked_check/);
    await expect(
      row({ status: 'PENDING', organizationId: aub }),
    ).rejects.toThrow(/achievement_asked_check/);
  });

  it('refuses a rejection without a reason, and a reason without a rejection', async () => {
    const reviewedAt = new Date();
    await expect(
      row({ ...asked(), status: 'REJECTED', reviewedAt }),
    ).rejects.toThrow(/achievement_rejection_reason_check/);
    await expect(
      row({ ...asked(), status: 'VERIFIED', reviewedAt, rejectionReason: 'x' }),
    ).rejects.toThrow(/achievement_rejection_reason_check/);
  });

  it('refuses a decision without its time, and a time without a decision', async () => {
    await expect(row({ ...asked(), status: 'VERIFIED' })).rejects.toThrow(
      /achievement_reviewed_check/,
    );
    await expect(
      row({ ...asked(), status: 'PENDING', reviewedAt: new Date() }),
    ).rejects.toThrow(/achievement_reviewed_check/);
  });

  it('refuses unknown types, statuses and sources, and titles and years out of range', async () => {
    await expect(row({ type: 'BLOG_POST' })).rejects.toThrow(
      /achievement_type_check/,
    );
    await expect(row({ ...asked(), status: 'APPROVED' })).rejects.toThrow(
      /achievement_status_check/,
    );
    await expect(row({ source: 'SCRAPED' })).rejects.toThrow(
      /achievement_source_check/,
    );
    await expect(row({ title: '  a ' })).rejects.toThrow(
      /achievement_title_check/,
    );
    await expect(row({ year: 1900 })).rejects.toThrow(/achievement_year_check/);
  });

  it('keeps audit rows when the actor is deleted, and refuses a free-text action', async () => {
    await expect(
      ownerPrisma().auditLog.create({ data: { action: 'verified it' } }),
    ).rejects.toThrow(/audit_log_action_check/);
    const actor = await prisma.user.create({
      data: { email: `actor-${run}@achievement-schema.example` },
    });
    const log = await ownerPrisma().auditLog.create({
      data: { actorId: actor.id, action: 'ACHIEVEMENT_VERIFIED' },
    });
    await prisma.user.delete({ where: { id: actor.id } });
    const kept = await ownerPrisma().auditLog.findUniqueOrThrow({
      where: { id: log.id },
    });
    expect(kept.actorId).toBeNull();
    await ownerPrisma().auditLog.delete({ where: { id: log.id } });
  });
});
