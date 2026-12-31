import { z } from 'zod';

// GET /paper-reviews: OPEN oldest first, DECIDED newest first
export const paperReviewListRequestSchema = z.object({
  status: z.enum(['OPEN', 'DECIDED']).default('OPEN'),
  cursor: z.uuid().optional(), // nextCursor of the page before
});
export type PaperReviewListRequest = z.infer<
  typeof paperReviewListRequestSchema
>;
