import { z } from 'zod';
import { paperCardResponseSchema } from './paper-card.response';

export const paperFeedResponseSchema = z.object({
  papers: z.array(paperCardResponseSchema),
  nextCursor: z.string().nullable(),
});
export type PaperFeedResponse = z.infer<typeof paperFeedResponseSchema>;
