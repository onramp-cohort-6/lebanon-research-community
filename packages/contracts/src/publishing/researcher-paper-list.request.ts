import { z } from 'zod';

// GET /researchers/:id/papers (query)
export const researcherPaperListRequestSchema = z.object({
  // nextCursor of the page before: a place in the order, not a paper
  cursor: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,200}$/)
    .optional(),
});
export type ResearcherPaperListRequest = z.infer<
  typeof researcherPaperListRequestSchema
>;
