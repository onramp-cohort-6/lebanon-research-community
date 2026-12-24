import { Injectable } from '@nestjs/common';
import type { InstitutionLeaderboardResponse } from '@repo/contracts';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class InstitutionRankingService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Rewrites institution_ranking from the achievements verified in the last
   * 12 months (a unit's verification counts for its organization). Returns how
   * many institutions are ranked. Neither table is under row-level security.
   */
  async recompute(): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      // One recount at a time: two at once would both insert the same rows.
      // The leaderboard can still be read while this is held.
      await tx.$executeRaw`LOCK TABLE "public"."institution_ranking" IN EXCLUSIVE MODE`;
      await tx.institutionRanking.deleteMany();
      return tx.$executeRaw`
        INSERT INTO "public"."institution_ranking" (organization_id, verified_count, rank)
        SELECT a.organization_id, COUNT(*)::int, (RANK() OVER (ORDER BY COUNT(*) DESC))::int
        FROM "public"."achievement" a
        JOIN "public"."organization" o ON o.id = a.organization_id AND o.status = 'ACTIVE'
        WHERE a.status = 'VERIFIED' AND a.reviewed_at >= now() - interval '12 months'
        GROUP BY a.organization_id`;
    });
  }

  async isEmpty(): Promise<boolean> {
    return (await this.prisma.institutionRanking.count()) === 0;
  }

  async leaderboard(limit: number): Promise<InstitutionLeaderboardResponse> {
    const rows = await this.prisma.institutionRanking.findMany({
      // An institution suspended since the last count is hidden at once
      where: { organization: { status: 'ACTIVE' } },
      orderBy: [
        { rank: 'asc' },
        { organization: { name: 'asc' } },
        { organizationId: 'asc' },
      ],
      take: limit,
      select: {
        rank: true,
        verifiedCount: true,
        computedAt: true,
        organization: { select: { id: true, name: true, shortName: true } },
      },
    });
    return {
      computedAt: rows[0]?.computedAt ?? null,
      institutions: rows.map(({ organization, rank, verifiedCount }) => ({
        ...organization,
        rank,
        verifiedCount,
      })),
    };
  }
}
