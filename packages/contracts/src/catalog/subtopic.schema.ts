import { z } from 'zod';

export const subtopicSchema = z.object({
  slug: z.string(),
  name: z.string(),
});
export type Subtopic = z.infer<typeof subtopicSchema>;
