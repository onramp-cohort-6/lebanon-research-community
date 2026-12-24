import { Injectable, NotFoundException } from '@nestjs/common';
import type { PaperRatingResponse } from '@repo/contracts';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { PrismaService } from '../database/prisma.service';
import type { WorkspaceTx } from '../database/workspace-scope';

/**
 * A club's ratings of its papers (task-34): one per member per paper, 1 to 5
 * stars. Every member sees the club's average; a member writes only their own
 * rating, and row-level security enforces it again.
 */
@Injectable()
export class PaperRatingsService {
  constructor(private readonly prisma: PrismaService) {}

  get(scope: WorkspaceScope, paperId: string): Promise<PaperRatingResponse> {
    return this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      async (tx) => {
        await requirePaper(tx, paperId);
        return readRating(tx, paperId, scope.userId);
      },
    );
  }

  /** Creates the caller's rating of the paper, or replaces the one they gave. */
  set(
    scope: WorkspaceScope,
    paperId: string,
    stars: number,
  ): Promise<PaperRatingResponse> {
    return this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      async (tx) => {
        // One statement, so a double click cannot insert twice. Prisma's upsert
        // is not used: with the scope's filter in its where, it reads and then
        // writes. Raw SQL is not scoped by forWorkspace, so it names the
        // workspace itself. No row means no such paper in this club; the lock
        // keeps the paper from being removed before the rating is written.
        const written = await tx.$executeRaw`
          INSERT INTO "public"."paper_rating"
            (id, workspace_id, workspace_paper_id, user_id, stars, updated_at)
          SELECT uuidv7(), workspace_id, id, ${scope.userId}::uuid, ${stars}::int, now()
          FROM "public"."workspace_paper"
          WHERE id = ${paperId}::uuid AND workspace_id = ${scope.workspaceId}::uuid
          FOR KEY SHARE
          ON CONFLICT (workspace_paper_id, user_id)
          DO UPDATE SET stars = EXCLUDED.stars, updated_at = EXCLUDED.updated_at`;
        if (written === 0) throw new NotFoundException('Paper not found.');
        return readRating(tx, paperId, scope.userId);
      },
    );
  }

  /** Removes the caller's rating; nothing to remove is not an error. */
  async remove(scope: WorkspaceScope, paperId: string): Promise<void> {
    await this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      async (tx) => {
        await requirePaper(tx, paperId);
        await tx.paperRating.deleteMany({
          where: { workspacePaperId: paperId, userId: scope.userId },
        });
      },
    );
  }
}

async function requirePaper(tx: WorkspaceTx, paperId: string): Promise<void> {
  const paper = await tx.workspacePaper.findFirst({
    where: { id: paperId },
    select: { id: true },
  });
  if (!paper) throw new NotFoundException('Paper not found.');
}

async function readRating(
  tx: WorkspaceTx,
  paperId: string,
  userId: string,
): Promise<PaperRatingResponse> {
  const where = { workspacePaperId: paperId };
  const all = await tx.paperRating.aggregate({
    where,
    _avg: { stars: true },
    _count: { stars: true },
  });
  const mine = await tx.paperRating.findFirst({
    where: { ...where, userId },
    select: { stars: true },
  });
  return toRatingResponse(all._avg.stars, all._count.stars, mine?.stars);
}

/** The mean rounded to one decimal; null when nobody has rated. */
export function toRatingResponse(
  mean: number | null,
  count: number,
  mine: number | undefined,
): PaperRatingResponse {
  return {
    average: mean === null ? null : Math.round(mean * 10) / 10,
    count,
    mine: mine ?? null,
  };
}
