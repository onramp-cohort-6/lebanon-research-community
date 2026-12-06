import { z } from 'zod';

// PATCH /achievements/:id/review (organization admins only)
export const achievementReviewRequestSchema = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('VERIFY') }),
  z.object({
    decision: z.literal('REJECT'),
    reason: z.string().trim().min(5, 'Give a reason').max(500),
  }),
]);
export type AchievementReviewRequest = z.infer<
  typeof achievementReviewRequestSchema
>;
