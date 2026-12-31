import { z } from 'zod';
import { clubCardResponseSchema } from './club-card.response';
import { membershipRoleSchema } from './membership-role.schema';
import { paperAddPolicySchema } from './paper-add-policy.schema';

const subScoresSchema = z.object({
  clarity: z.number().nullable(),
  activity: z.number().nullable(),
  mentorship: z.number().nullable(),
});

const starsSchema = z.number().int().min(1).max(5);

const myRatingSchema = z.object({
  stars: starsSchema,
  clarity: starsSchema.nullable(),
  activity: starsSchema.nullable(),
  mentorship: starsSchema.nullable(),
  review: z.string().nullable(),
});

// GET /clubs/:slug. The my* fields describe the calling user.
export const clubDetailResponseSchema = clubCardResponseSchema.extend({
  // The slugs behind `subtopics`, for the settings form
  subtopicSlugs: z.array(z.string()),
  paperAddPolicy: paperAddPolicySchema,
  // null once the founder deleted their account (Workspace.founderId SetNull)
  founder: z.object({ id: z.uuid(), name: z.string() }).nullable(),
  institution: z.string().nullable(),
  subScores: subScoresSchema,
  myRole: membershipRoleSchema.nullable(),
  hasPendingJoinRequest: z.boolean(),
  // The caller's own rating, for the edit form; null before they rate
  myRating: myRatingSchema.nullable(),
  // Why the caller cannot rate, or null when they can
  rateBlockedReason: z
    .enum(['NOT_MEMBER', 'IS_ADMIN', 'IS_FOUNDER'])
    .nullable(),
});
export type ClubDetailResponse = z.infer<typeof clubDetailResponseSchema>;
