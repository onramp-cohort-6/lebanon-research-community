import { z } from 'zod';
import { researcherSummaryResponseSchema } from './researcher-summary.response';

export const researcherListResponseSchema = z.object({
  researchers: z.array(researcherSummaryResponseSchema),
  total: z.number().int(),
});
export type ResearcherListResponse = z.infer<
  typeof researcherListResponseSchema
>;
