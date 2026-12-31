import { z } from 'zod';
import { paperReviewResponseSchema } from './paper-review.response';

// GET /paper-reviews
export const paperReviewListResponseSchema = z.object({
  items: z.array(paperReviewResponseSchema),
  nextCursor: z.uuid().nullable(),
  openCount: z.number().int(),
});
export type PaperReviewListResponse = z.infer<
  typeof paperReviewListResponseSchema
>;
