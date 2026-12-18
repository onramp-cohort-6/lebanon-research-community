import { z } from 'zod';

// The entry's submittedAt as the admin saw it in the queue. Every edit
// changes it, so a decision applies only to the version the admin checked
// (409 otherwise).
const seen = { submittedAt: z.iso.datetime({ offset: true }) };

// PATCH /achievements/:id/review (organization admins only)
export const achievementReviewRequestSchema = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('VERIFY'), ...seen }),
  z.object({
    decision: z.literal('REJECT'),
    reason: z.string().trim().min(5, 'Give a reason').max(500),
    ...seen,
  }),
]);
export type AchievementReviewRequest = z.infer<
  typeof achievementReviewRequestSchema
>;
