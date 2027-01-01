import { z } from 'zod';

// GET /paper-reviews: OPEN oldest first, DECIDED newest first
export const paperReviewListRequestSchema = z.object({
  status: z.enum(['OPEN', 'DECIDED']).default('OPEN'),
  // nextCursor of the page before. It holds a place in the order, not an entry,
  // so a decision on that entry never empties the next page.
  cursor: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,200}$/)
    .optional(),
});
export type PaperReviewListRequest = z.infer<
  typeof paperReviewListRequestSchema
>;
