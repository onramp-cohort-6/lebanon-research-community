import { z } from 'zod';
import { clubCardResponseSchema } from './club-card.response';
import { membershipRoleSchema } from './membership-role.schema';

const subScoresSchema = z.object({
  clarity: z.number().nullable(),
  activity: z.number().nullable(),
  mentorship: z.number().nullable(),
});

// GET /clubs/:slug. The my* fields describe the calling user.
export const clubDetailResponseSchema = clubCardResponseSchema.extend({
  // null once the founder deleted their account (Workspace.founderId SetNull)
  founder: z.object({ id: z.uuid(), name: z.string() }).nullable(),
  institution: z.string().nullable(),
  subScores: subScoresSchema,
  myRole: membershipRoleSchema.nullable(),
  hasPendingJoinRequest: z.boolean(),
  myRating: z.number().int().min(1).max(5).nullable(),
  // Why the caller cannot rate, or null when they can
  rateBlockedReason: z.enum(['NOT_MEMBER', 'IS_ADMIN']).nullable(),
});
export type ClubDetailResponse = z.infer<typeof clubDetailResponseSchema>;
