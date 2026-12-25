import { z } from 'zod';
import { paperCardResponseSchema } from './paper-card.response';

// GET /papers: one page of 20
export const paperFeedResponseSchema = z.object({
  papers: z.array(paperCardResponseSchema),
  // Pass as `cursor` for the next page; null on the last page
  nextCursor: z.string().nullable(),
});
export type PaperFeedResponse = z.infer<typeof paperFeedResponseSchema>;
