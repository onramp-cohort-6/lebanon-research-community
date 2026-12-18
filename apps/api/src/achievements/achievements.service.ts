import {
  BadRequestException,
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
} from '@repo/contracts';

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

  async remove(userId: string, id: string): Promise<void> {
    const current = await this.findOwn(userId, id);
    await this.prisma.achievement.delete({ where: { id: current.id } });
    this.logger.log(
      `achievement ${id} deleted by ${userId} (was ${current.status})`,
    );
  }

  // ---------------------------------------------------------------- helpers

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
