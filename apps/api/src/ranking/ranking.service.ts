import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { RANKING_WEIGHT } from '../workspaces/rating-rules';

@Injectable()
export class RankingService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Recounts every club's ratings from `club_rating` and rewrites every
   * rankScore with a fresh platform average C, in one statement. It repairs
   * counters that drifted (a deleted account's ratings cascade away without
   * touching them), and gives a club with no ratings C.
   *
   * This is a cross-workspace job, not a request, so it runs outside
   * forWorkspace on purpose. When row-level security arrives (task-26) it
   * will call a SECURITY DEFINER function instead.
   */
  async recompute(): Promise<{ clubs: number; platformAverage: number }> {
    const [row] = await this.prisma.$transaction(async (tx) => {
      // Lock every club first, as a rating does (club-ratings.service.ts):
      // a rating in flight commits before the count below starts, under Read
      // Committed it then sees that rating, and a new one waits for the
      // rewrite. Counting first and updating after could write counters that
      // miss a rating committed in between. Only the clubs locked here are
      // recounted: a club created after this lock is left for the next run.
      const locked = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id::text AS id FROM "public"."workspace" ORDER BY id FOR UPDATE`;
      const ids = locked.map((club) => club.id);
      return tx.$queryRaw<{ clubs: number; c: number }[]>`
      WITH counted AS (
        SELECT
          w.id,
          COUNT(r.user_id)::int AS rating_count,
          COALESCE(SUM(r.stars), 0)::int AS rating_sum,
          COUNT(r.clarity)::int AS clarity_count,
          COALESCE(SUM(r.clarity), 0)::int AS clarity_sum,
          COUNT(r.activity)::int AS activity_count,
          COALESCE(SUM(r.activity), 0)::int AS activity_sum,
          COUNT(r.mentorship)::int AS mentorship_count,
          COALESCE(SUM(r.mentorship), 0)::int AS mentorship_sum
        FROM "public"."workspace" w
        LEFT JOIN "public"."club_rating" r ON r.workspace_id = w.id
        WHERE w.id = ANY(${ids}::uuid[])
        GROUP BY w.id
      ),
      platform AS (
        SELECT COALESCE(SUM(rating_sum)::float8 / NULLIF(SUM(rating_count), 0), 0) AS c
        FROM counted
      ),
      updated AS (
        UPDATE "public"."workspace" w SET
          rating_count = counted.rating_count,
          rating_sum = counted.rating_sum,
          clarity_count = counted.clarity_count,
          clarity_sum = counted.clarity_sum,
          activity_count = counted.activity_count,
          activity_sum = counted.activity_sum,
          mentorship_count = counted.mentorship_count,
          mentorship_sum = counted.mentorship_sum,
          rank_score = (counted.rating_sum + ${RANKING_WEIGHT}::int * platform.c)
                       / (counted.rating_count + ${RANKING_WEIGHT}::int)
        FROM counted, platform
        WHERE w.id = counted.id
        RETURNING w.id
      )
      SELECT (SELECT COUNT(*) FROM updated)::int AS clubs, platform.c AS c
      FROM platform`;
    });
    // The SELECT always returns one row
    if (!row) throw new Error('ranking recompute returned no row');
    return { clubs: row.clubs, platformAverage: row.c };
  }
}
