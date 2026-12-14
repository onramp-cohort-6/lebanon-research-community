import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import type { Prisma } from '@repo/db';
import type {
  AchievementCreateRequest,
  AchievementListResponse,
  AchievementResponse,
  AchievementStatus,
  AchievementType,
  AchievementUpdateRequest,
} from '@repo/contracts';
import { nextStatus } from './achievement-status';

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

@Injectable()
export class AchievementsService {
  private readonly logger = new Logger(AchievementsService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ---------------------------------------------------------------- the owner

  async listMine(userId: string): Promise<AchievementListResponse> {
    const rows = await this.prisma.achievement.findMany({
      where: { userId },
      select: achievementSelect,
      orderBy: [{ year: 'desc' }, { createdAt: 'desc' }],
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
