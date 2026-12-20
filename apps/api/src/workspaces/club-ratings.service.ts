import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { ClubRatingCreateRequest } from '@repo/contracts';
import { PrismaService } from '../database/prisma.service';
import { rateBlockedReason } from './club-rules';
import { RANKING_WEIGHT, ratingDeltas, type Scores } from './rating-rules';

const BLOCKED_MESSAGE = {
  NOT_MEMBER: 'Only members can rate this club.',
  IS_ADMIN: 'Admins cannot rate their own club.',
  IS_FOUNDER: 'Founders cannot rate their own club.',
} as const;

/**
 * Club ratings (task-16): one rating per member per club, editable. The
 * rating, the club's counters and its rankScore are written in one
 * transaction. Only the slug lookup is a public read of `workspace`, as in
 * JoinRequestsService.
 */
@Injectable()
export class ClubRatingsService {
  private readonly logger = new Logger(ClubRatingsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Creates the caller's rating of the club, or replaces the one they gave. */
  async rate(
    slug: string,
    userId: string,
    body: ClubRatingCreateRequest,
  ): Promise<void> {
    const club = await this.prisma.workspace.findUnique({
      where: { slug },
      select: { id: true, founderId: true },
    });
    if (!club) throw new NotFoundException('Club not found.');

    const next: Scores = {
      stars: body.stars,
      clarity: body.clarity ?? null,
      activity: body.activity ?? null,
      mentorship: body.mentorship ?? null,
    };
    const review = body.review?.trim() || null;

    await this.prisma.forWorkspace(club.id, userId, async (tx) => {
      // Ratings of one club are written one at a time: the lock is held to the
      // end of this transaction, so two ratings (ten members at once, a double
      // click) cannot both read the same counters. Raw SQL is not scoped by
      // forWorkspace, so it names the workspace itself. Other clubs do not wait.
      await tx.$queryRaw`SELECT id FROM "public"."workspace" WHERE id = ${club.id}::uuid FOR UPDATE`;

      const membership = await tx.membership.findFirst({
        where: { userId },
        select: { role: true },
      });
      const reason = rateBlockedReason(
        membership?.role ?? null,
        club.founderId === userId,
      );
      if (reason) throw new ForbiddenException(BLOCKED_MESSAGE[reason]);

      const previous = await tx.clubRating.findFirst({
        where: { userId },
        select: {
          stars: true,
          clarity: true,
          activity: true,
          mentorship: true,
        },
      });
      const data = { ...next, review };
      if (previous) {
        await tx.clubRating.updateMany({ where: { userId }, data });
      } else {
        await tx.clubRating.create({
          data: { workspaceId: club.id, userId, ...data },
        });
      }

      const d = ratingDeltas(previous, next);
      await tx.$executeRaw`
        UPDATE "public"."workspace" SET
          rating_count = rating_count + ${d.count}::int,
          rating_sum = rating_sum + ${d.sum}::int,
          clarity_count = clarity_count + ${d.clarityCount}::int,
          clarity_sum = clarity_sum + ${d.claritySum}::int,
          activity_count = activity_count + ${d.activityCount}::int,
          activity_sum = activity_sum + ${d.activitySum}::int,
          mentorship_count = mentorship_count + ${d.mentorshipCount}::int,
          mentorship_sum = mentorship_sum + ${d.mentorshipSum}::int
        WHERE id = ${club.id}::uuid`;

      // C: the mean of every club rating, read after this rating is counted,
      // so the score depends on the totals and not on the order ratings came
      // in (an identical retry, or the platform's very first rating, gives the
      // same score). The nightly job rewrites every club with a fresh C.
      const [platform] = await tx.$queryRaw<{ c: number }[]>`
        SELECT COALESCE(SUM(rating_sum)::float8 / NULLIF(SUM(rating_count), 0), 0) AS c
        FROM "public"."workspace"`;
      // An aggregate always returns one row
      if (!platform) throw new Error('platform average query returned no row');
      // It mirrors bayesianScore: (sum + m·C) / (count + m)
      await tx.$executeRaw`
        UPDATE "public"."workspace" SET
          rank_score = (rating_sum + ${RANKING_WEIGHT}::int * ${platform.c}::float8)
                       / (rating_count + ${RANKING_WEIGHT}::int)
        WHERE id = ${club.id}::uuid`;
    });
    this.logger.log(
      `user ${userId} rated workspace ${club.id} ${body.stars} stars`,
    );
  }
}
