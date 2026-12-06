import { z } from 'zod';

export const topicSchema = z.object({
  slug: z.string(),
  name: z.string(),
  paperCount: z.number().int(),
});
export type Topic = z.infer<typeof topicSchema>;
