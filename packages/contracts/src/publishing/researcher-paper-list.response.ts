import { z } from 'zod';
import { paperCardResponseSchema } from '../catalog/paper-card.response';

// GET /researchers/:id/papers: the papers on a profile, last added first
export const researcherPaperListResponseSchema = z.object({
  papers: z.array(paperCardResponseSchema),
  total: z.number().int(),
  nextCursor: z.string().nullable(),
});
export type ResearcherPaperListResponse = z.infer<
  typeof researcherPaperListResponseSchema
>;
