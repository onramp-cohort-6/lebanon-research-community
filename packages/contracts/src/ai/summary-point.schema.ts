import { z } from 'zod';
import { citationSchema } from './citation.schema';

// One point of an AI answer about a paper (task-22, task-27): a sentence or
// two and the paragraphs it rests on.
export const summaryPointSchema = z.object({
  text: z.string(),
  citations: z.array(citationSchema),
});
export type SummaryPoint = z.infer<typeof summaryPointSchema>;
