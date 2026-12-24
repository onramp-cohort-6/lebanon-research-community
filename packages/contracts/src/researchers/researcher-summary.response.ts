import { z } from 'zod';
import { institutionSummarySchema } from './institution-summary.schema';

export const researcherSummaryResponseSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  headline: z.string(),
  city: z.string(),
  isAbroad: z.boolean(),
  primaryAffiliation: institutionSummarySchema.nullable(),
  fields: z.array(z.string()), // the names of their interests (subtopics)
  verifiedAchievementCount: z.number().int(),
  connectionCount: z.number().int(),
});
export type ResearcherSummaryResponse = z.infer<
  typeof researcherSummaryResponseSchema
>;
