import { z } from 'zod';

// GET /papers/:id/ai/terms: cached per paper like the summaries
export const keyTermListResponseSchema = z.object({
  terms: z.array(
    z.object({
      term: z.string(),
      definition: z.string(),
      sectionNumber: z.string(),
    }),
  ),
});
export type KeyTermListResponse = z.infer<typeof keyTermListResponseSchema>;
