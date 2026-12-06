import { z } from 'zod';

// Points at a passage of the same workspace paper
export const citationSchema = z.object({
  sectionNumber: z.string(),
  paragraphId: z.string(),
});
export type Citation = z.infer<typeof citationSchema>;
