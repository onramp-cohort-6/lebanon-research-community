import { z } from 'zod';

// Query for GET /papers: the papers browser
export const paperFeedRequestSchema = z.object({
  sort: z.enum(['new', 'cited']).default('new'),
  topic: z.string().optional(),
  q: z.string().trim().max(200).optional(),
  cursor: z.string().optional(),
});
export type PaperFeedRequest = z.input<typeof paperFeedRequestSchema>;
