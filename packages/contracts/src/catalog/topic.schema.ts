import { z } from 'zod';
import { subtopicSchema } from './subtopic.schema';

export const topicSchema = z.object({
  slug: z.string(),
  name: z.string(),
  // Distinct public papers tagged with any of its subtopics
  paperCount: z.number().int(),
  subtopics: z.array(subtopicSchema),
});
export type Topic = z.infer<typeof topicSchema>;
