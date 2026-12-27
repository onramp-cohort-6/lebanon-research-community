import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { Prisma } from '@repo/db';
import type {
  AchievementCreateRequest,
  AchievementListResponse,
  AchievementResponse,
  AchievementReviewRequest,
  AchievementStatus,
  AchievementType,
  AchievementUpdateRequest,
  VerificationItemResponse,
  VerificationQueueRequest,
  VerificationQueueResponse,
} from '@repo/contracts';
import { nextStatus, type AchievementMove } from './achievement-status';

const refSelect = { id: true, name: true, shortName: true } as const;

const achievementSelect = {
  id: true,
  type: true,
  title: true,
  year: true,
  proofUrl: true,
  status: true,
  rejectionReason: true,
  submittedAt: true,
  reviewedAt: true,
  organizationId: true,
  unitId: true,
  userId: true,
  organization: { select: refSelect },
  unit: { select: refSelect },
  user: { select: { id: true, name: true } },
} satisfies Prisma.AchievementSelect;

type AchievementRow = Prisma.AchievementGetPayload<{
  select: typeof achievementSelect;
}>;

const queueSelect = {
  ...achievementSelect,
  reviewedBy: { select: { id: true, name: true } },
  user: {
    select: {
      id: true,
      name: true,
      profile: { select: { headline: true } },
      affiliations: {
        select: {
          organizationId: true,
          isPrimary: true,
          organization: { select: refSelect },
        },
      },
    },
  },
} satisfies Prisma.AchievementSelect;

type QueueRow = Prisma.AchievementGetPayload<{ select: typeof queueSelect }>;

// The queue shows at most this many entries per status; it has no paging yet
const QUEUE_LIMIT = 100;
const RECENT_LIMIT = 5;

@Injectable()
export class AchievementsService {
  private readonly logger = new Logger(AchievementsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  // ---------------------------------------------------------------- the owner

  async listMine(userId: string): Promise<AchievementListResponse> {
    const rows = await this.prisma.achievement.findMany({
      where: { userId },
      select: achievementSelect,
      orderBy: [{ year: 'desc' }, { createdAt: 'desc' }],
    });
    return { achievements: rows.map(toResponse), total: rows.length };
  }

  /**
   * What institutions verified last, across the community. A verified
   * achievement is public: its owner's profile shows it to everyone, once they
   * finished onboarding (before that they have no profile to open).
   */
  async listRecent(): Promise<AchievementListResponse> {
    const rows = await this.prisma.achievement.findMany({
      where: { status: 'VERIFIED', user: { onboardedAt: { not: null } } },
      select: achievementSelect,
      orderBy: [{ reviewedAt: 'desc' }, { id: 'desc' }],
      take: RECENT_LIMIT,
    });
    return { achievements: rows.map(toResponse), total: rows.length };
  }

  async create(
    userId: string,
    input: AchievementCreateRequest,
  ): Promise<AchievementResponse> {
    await this.checkTarget(input);
    const row = await this.prisma.achievement.create({
      data: { userId, status: 'SELF_REPORTED', ...fields(input) },
      select: achievementSelect,
    });
    this.logger.log(
      `achievement ${row.id} logged by ${userId} (type ${row.type}, organization ${row.organizationId ?? 'none'})`,
    );
    return toResponse(row);
  }

  async update(
    userId: string,
    id: string,
    input: AchievementUpdateRequest,
  ): Promise<AchievementResponse> {
    const current = await this.findOwn(userId, id);
    await this.checkTarget(input);
    let status = nextStatus(current.status as AchievementStatus, 'EDIT');
    // An entry already asked goes back to the queue, unless the edit removed
    // the organization: then nobody is left to ask, and it is self-reported
    if (status === 'PENDING' && !input.institutionId) status = 'SELF_REPORTED';
    const row = await this.writeIfUnchanged(userId, current, {
      ...fields(input),
      status,
      ...(status === 'PENDING' ? { submittedAt: new Date() } : {}),
      ...(status === 'SELF_REPORTED' && current.status !== 'SELF_REPORTED'
        ? { submittedAt: null }
        : {}),
      rejectionReason: null,
      reviewedAt: null,
      reviewedById: null,
    });
    this.logger.log(
      `achievement ${id} edited by ${userId}: ${current.status} -> ${status}`,
    );
    return toResponse(row);
  }

  async requestVerification(
    userId: string,
    id: string,
  ): Promise<AchievementResponse> {
    const current = await this.findOwn(userId, id);
    const status = nextStatus(current.status as AchievementStatus, 'ASK');
    if (!current.organizationId) {
      throw new BadRequestException(
        'Name the institution that should verify this entry first',
      );
    }
    await this.checkTarget({ institutionId: current.organizationId });
    const row = await this.writeIfUnchanged(userId, current, {
      status,
      submittedAt: new Date(),
      rejectionReason: null,
      reviewedAt: null,
      reviewedById: null,
    });
    this.logger.log(
      `achievement ${id}: ${userId} asked organization ${current.organizationId}${current.unitId ? ` unit ${current.unitId}` : ''}`,
    );
    return toResponse(row);
  }

  async withdraw(userId: string, id: string): Promise<AchievementResponse> {
    const current = await this.findOwn(userId, id);
    const status = nextStatus(current.status as AchievementStatus, 'WITHDRAW');
    // Only while still pending: an admin may decide in the meantime
    const { count } = await this.prisma.achievement.updateMany({
      where: { id: current.id, userId, status: 'PENDING' },
      data: { status, submittedAt: null },
    });
    if (count === 0) {
      throw new ConflictException('This entry was decided meanwhile: reload');
    }
    const row = await this.prisma.achievement.findUniqueOrThrow({
      where: { id: current.id },
      select: achievementSelect,
    });
    this.logger.log(`achievement ${id}: request withdrawn by ${userId}`);
    return toResponse(row);
  }

  async remove(userId: string, id: string): Promise<void> {
    const current = await this.findOwn(userId, id);
    await this.prisma.achievement.delete({ where: { id: current.id } });
    this.logger.log(
      `achievement ${id} deleted by ${userId} (was ${current.status})`,
    );
  }

  /**
   * The entries shown on a public profile: everything but a rejection, whose
   * reason stays between the owner and the institution. Newest year first.
   */
  async listPublic(userId: string): Promise<AchievementResponse[]> {
    const rows = await this.prisma.achievement.findMany({
      where: { userId, status: { not: 'REJECTED' } },
      select: achievementSelect,
      orderBy: [{ year: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map(toResponse);
  }

  // ---------------------------------------------------------------- admins

  async queue(
    adminId: string,
    query: VerificationQueueRequest,
  ): Promise<VerificationQueueResponse> {
    const scopes = await this.prisma.organizationAdmin.findMany({
      where: { userId: adminId, organization: { status: 'ACTIVE' } },
      select: {
        organizationId: true,
        unitId: true,
        organization: { select: refSelect },
      },
      orderBy: { organization: { name: 'asc' } },
    });
    const first = scopes[0];
    if (!first) {
      throw new ForbiddenException('Only institution admins have a queue');
    }
    const institutions = uniqueBy(
      scopes.map((s) => s.organization),
      (o) => o.id,
    ).map((o) => ({
      ...o,
      wholeInstitution: scopes.some(
        (s) => s.organizationId === o.id && s.unitId === null,
      ),
    }));
    const organizationId = query.institutionId ?? first.organizationId;
    const mine = scopes.filter((s) => s.organizationId === organizationId);
    if (mine.length === 0) {
      throw new ForbiddenException('You are not an admin of that institution');
    }

    // An organization-wide admin sees every entry asked of the organization;
    // a unit admin only the entries asked of their own units (task-12, 4A)
    const wholeOrganization = mine.some((s) => s.unitId === null);
    const scope: Prisma.AchievementWhereInput = wholeOrganization
      ? { organizationId }
      : {
          organizationId,
          unitId: { in: mine.map((s) => s.unitId as string) },
        };
    const status = query.status ?? 'PENDING';
    const q = query.q?.trim();
    // The type and text filters narrow the tab counts too, so each tab's
    // number matches the rows it lists
    const filters: Prisma.AchievementWhereInput = {
      ...scope,
      ...(query.type ? { type: query.type } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: 'insensitive' } },
              { user: { name: { contains: q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const where: Prisma.AchievementWhereInput = { ...filters, status };

    const [rows, grouped] = await Promise.all([
      this.prisma.achievement.findMany({
        where,
        select: queueSelect,
        // Waiting entries oldest first; decisions newest first (the history)
        orderBy:
          status === 'PENDING'
            ? [{ submittedAt: 'asc' }, { id: 'asc' }]
            : [{ reviewedAt: 'desc' }, { id: 'desc' }],
        take: QUEUE_LIMIT,
      }),
      this.prisma.achievement.groupBy({
        by: ['status'],
        where: {
          ...filters,
          status: { in: ['PENDING', 'VERIFIED', 'REJECTED'] },
        },
        _count: { _all: true },
      }),
    ]);
    const count = (s: string) =>
      grouped.find((g) => g.status === s)?._count._all ?? 0;

    this.logger.log(
      `queue for ${adminId}: organization ${organizationId} (${wholeOrganization ? 'whole' : `${mine.length} unit(s)`}), ${status}, ${rows.length} entries`,
    );
    return {
      items: rows.map((r) => toQueueItem(r, organizationId)),
      counts: {
        pending: count('PENDING'),
        verified: count('VERIFIED'),
        rejected: count('REJECTED'),
      },
      institutions,
    };
  }

  async review(
    adminId: string,
    id: string,
    input: AchievementReviewRequest,
  ): Promise<AchievementResponse> {
    const current = await this.prisma.achievement.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        userId: true,
        organizationId: true,
        unitId: true,
      },
    });
    if (!current) throw new NotFoundException('Achievement not found');
    if (!(await this.canReview(adminId, current))) {
      this.logger.warn(
        `review refused: ${adminId} is not an admin for achievement ${id}`,
      );
      throw new ForbiddenException(
        'Only an admin of the named institution can decide on this entry',
      );
    }
    if (current.userId === adminId) {
      throw new ForbiddenException('You cannot decide on your own entry');
    }
    const move: AchievementMove =
      input.decision === 'VERIFY' ? 'VERIFY' : 'REJECT';
    const status = nextStatus(current.status as AchievementStatus, move);
    const reviewedAt = new Date();

    let notificationId: string | null = null;
    const row = await this.prisma.forUser(adminId, async (tx) => {
      // Only a still-pending entry changes: two admins deciding at once can't
      // both win, and an entry the owner withdrew meanwhile stays withdrawn
      const { count } = await tx.achievement.updateMany({
        // ...and only while it still names the organization and unit the
        // admin's rights were checked against: the owner may edit it meanwhile
        where: {
          id,
          status: 'PENDING',
          organizationId: current.organizationId,
          unitId: current.unitId,
          // ...and only the version the admin saw: every edit changes it
          submittedAt: new Date(input.submittedAt),
        },
        data: {
          status,
          reviewedAt,
          reviewedById: adminId,
          rejectionReason: input.decision === 'REJECT' ? input.reason : null,
        },
      });
      if (count === 0) {
        throw new ConflictException(
          'This entry changed while you were deciding: reload the queue',
        );
      }
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          workspaceId: null, // verification belongs to an institution (task-12, 5A)
          action:
            status === 'VERIFIED'
              ? 'ACHIEVEMENT_VERIFIED'
              : 'ACHIEVEMENT_REJECTED',
          detail: {
            achievementId: id,
            organizationId: current.organizationId,
            unitId: current.unitId,
            ownerId: current.userId,
          },
        },
      });
      const decided = await tx.achievement.findUniqueOrThrow({
        where: { id },
        select: achievementSelect,
      });
      // Written with the decision, so the owner is never left uninformed
      const institution = decided.organization?.name ?? 'An institution';
      notificationId = await this.notifications.create(tx, {
        userId: decided.userId,
        workspaceId: null, // verification belongs to an institution, not a club
        kind:
          status === 'VERIFIED'
            ? 'ACHIEVEMENT_VERIFIED'
            : 'ACHIEVEMENT_REJECTED',
        // A rejection gives the reason, so the owner knows what to fix (cut
        // at 300 characters; the full reason is on the achievements page)
        text:
          input.decision === 'REJECT'
            ? `${institution} did not verify "${decided.title}": ${input.reason}`
            : `${institution} verified "${decided.title}"`,
        href: '/achievements',
        key: `achievement:${id}:${reviewedAt.toISOString()}`,
        email: true,
      });
      return decided;
    });
    await this.notifications.dispatch([notificationId], null);
    this.logger.log(`achievement ${id} ${status.toLowerCase()} by ${adminId}`);
    return toResponse(row);
  }

  // ---------------------------------------------------------------- helpers

  // Writes only if the entry still has the status, institution and unit the
  // move was worked out from: an admin's decision, a withdraw or an edit in
  // another tab meanwhile makes it a 409 instead of silently undoing them
  private async writeIfUnchanged(
    userId: string,
    current: {
      id: string;
      status: string;
      organizationId: string | null;
      unitId: string | null;
    },
    data: Prisma.AchievementUncheckedUpdateManyInput,
  ): Promise<AchievementRow> {
    const { count } = await this.prisma.achievement.updateMany({
      where: {
        id: current.id,
        userId,
        status: current.status,
        organizationId: current.organizationId,
        unitId: current.unitId,
      },
      data,
    });
    if (count === 0) {
      this.logger.warn(`achievement ${current.id} changed meanwhile: 409`);
      throw new ConflictException('This entry changed meanwhile: reload');
    }
    return this.prisma.achievement.findUniqueOrThrow({
      where: { id: current.id },
      select: achievementSelect,
    });
  }

  private async findOwn(userId: string, id: string) {
    const row = await this.prisma.achievement.findFirst({
      where: { id, userId },
      select: { id: true, status: true, organizationId: true, unitId: true },
    });
    if (!row) throw new NotFoundException('Achievement not found');
    return row;
  }

  // The organization must be listed (ACTIVE: able to verify), and the unit
  // must be one of its own
  private async checkTarget(input: {
    institutionId?: string;
    unitId?: string;
  }): Promise<void> {
    if (!input.institutionId) return;
    const organization = await this.prisma.organization.findFirst({
      where: { id: input.institutionId, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!organization) {
      throw new BadRequestException('That institution is not listed');
    }
    if (input.unitId) {
      const unit = await this.prisma.organizationUnit.findFirst({
        where: { id: input.unitId, organizationId: input.institutionId },
        select: { id: true },
      });
      if (!unit) {
        throw new BadRequestException(
          'That unit is not part of the institution',
        );
      }
    }
  }

  // An organization-wide admin decides on any entry of the organization; a
  // unit admin only on entries asked of that unit (task-12, 4A)
  private async canReview(
    adminId: string,
    a: { organizationId: string | null; unitId: string | null },
  ): Promise<boolean> {
    if (!a.organizationId) return false;
    const scope = await this.prisma.organizationAdmin.findFirst({
      where: {
        userId: adminId,
        organizationId: a.organizationId,
        organization: { status: 'ACTIVE' },
        OR: [{ unitId: null }, ...(a.unitId ? [{ unitId: a.unitId }] : [])],
      },
      select: { id: true },
    });
    return scope !== null;
  }
}

function fields(input: AchievementCreateRequest) {
  return {
    type: input.type,
    title: input.title,
    year: input.year,
    proofUrl: input.proofUrl || null,
    organizationId: input.institutionId ?? null,
    unitId: input.institutionId ? (input.unitId ?? null) : null,
  };
}

function toResponse(r: AchievementRow): AchievementResponse {
  return {
    id: r.id,
    type: r.type as AchievementType,
    title: r.title,
    year: r.year,
    proofUrl: r.proofUrl,
    institution: r.organization,
    unit: r.unit,
    status: r.status as AchievementStatus,
    submittedAt: r.submittedAt?.toISOString() ?? null,
    verifiedAt:
      r.status === 'VERIFIED' ? (r.reviewedAt?.toISOString() ?? null) : null,
    rejectionReason: r.rejectionReason,
    owner: { id: r.user.id, name: r.user.name },
  };
}

function toQueueItem(
  r: QueueRow,
  organizationId: string,
): VerificationItemResponse {
  const primary = r.user.affiliations.find((a) => a.isPrimary);
  return {
    ...toResponse(r),
    owner: {
      id: r.user.id,
      name: r.user.name,
      headline: r.user.profile?.headline ?? '',
      primaryAffiliation: primary?.organization ?? null,
    },
    affiliationMatches: r.user.affiliations.some(
      (a) => a.organizationId === organizationId,
    ),
    submittedAt: (r.submittedAt ?? r.reviewedAt ?? new Date(0)).toISOString(),
    reviewedAt: r.reviewedAt?.toISOString() ?? null,
    reviewedBy: r.reviewedBy,
  };
}

function uniqueBy<T>(items: T[], key: (t: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((t) => !seen.has(key(t)) && seen.add(key(t)));
}
