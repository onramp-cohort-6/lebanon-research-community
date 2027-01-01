import { z } from 'zod';

// Fits in the notification that carries it (300 characters with its own words)
export const PAPER_REVIEW_REASON_MAX = 250;

// POST /paper-reviews/:id/decision (platform admins only)
export const paperReviewDecideRequestSchema = z.discriminatedUnion('decision', [
  z.object({
    decision: z.literal('ACCEPT'),
    // Which author the person is; null = the paper does not list them
    authorPosition: z.number().int().min(0).nullable(),
    // The account that has this author now and loses it. Without it, an author
    // someone already has is a 409.
    replacesUserId: z.uuid().optional(),
  }),
  z.object({
    decision: z.literal('REFUSE'),
    reason: z
      .string()
      .trim()
      .min(5, 'Give a reason')
      .max(PAPER_REVIEW_REASON_MAX),
  }),
]);
export type PaperReviewDecideRequest = z.infer<
  typeof paperReviewDecideRequestSchema
>;
