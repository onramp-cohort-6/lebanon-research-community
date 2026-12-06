import { z } from 'zod';
import { dateSchema } from '../common';
import { citationSchema } from './citation.schema';

export const askPaperResponseSchema = z.object({
  answer: z.array(
    z.object({ text: z.string(), citations: z.array(citationSchema) }),
  ),
  // 20 questions per member per club per hour
  remainingQuestions: z.number().int(),
  resetsAt: dateSchema,
});
export type AskPaperResponse = z.infer<typeof askPaperResponseSchema>;
