import { z } from 'zod';

// GET /researchers/:id/papers (query)
export const researcherPaperListRequestSchema = z.object({
  cursor: z.uuid().optional(), // nextCursor of the page before
});
export type ResearcherPaperListRequest = z.infer<
  typeof researcherPaperListRequestSchema
>;
