import { z } from 'zod';
import { researcherSummaryResponseSchema } from './researcher-summary.response';

// GET /researchers: one page of 20, sorted by name, or the best match first
// when searching
export const researcherListResponseSchema = z.object({
  researchers: z.array(researcherSummaryResponseSchema),
  // Everyone matching the filters, across all pages (at most 1,000 counted
  // when searching)
  total: z.number().int(),
  // Pass as `cursor` for the next page; null on the last page
  nextCursor: z.string().nullable(),
});
export type ResearcherListResponse = z.infer<
  typeof researcherListResponseSchema
>;
