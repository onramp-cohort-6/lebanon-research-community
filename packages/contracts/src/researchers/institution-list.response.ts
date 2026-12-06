import { z } from 'zod';
import { institutionSummarySchema } from './institution-summary.schema';

// GET /institutions
export const institutionListResponseSchema = z.object({
  institutions: z.array(institutionSummarySchema),
});
export type InstitutionListResponse = z.infer<
  typeof institutionListResponseSchema
>;
