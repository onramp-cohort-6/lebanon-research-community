import { z } from 'zod';
import { dateSchema } from '../common';
import { institutionSummarySchema } from '../researchers/institution-summary.schema';
import { achievementResponseSchema } from './achievement.response';

// One entry in an institution admin's queue, with what the admin needs to decide
export const verificationItemResponseSchema = achievementResponseSchema.extend({
  owner: z.object({
    id: z.uuid(),
    name: z.string(),
    headline: z.string(),
    primaryAffiliation: institutionSummarySchema.nullable(),
  }),
  // True when the researcher lists the reviewing institution among their affiliations
  affiliationMatches: z.boolean(),
  submittedAt: dateSchema, // always set in the queue
  reviewedAt: dateSchema.nullable(),
  reviewedBy: z.object({ id: z.uuid(), name: z.string() }).nullable(),
});
export type VerificationItemResponse = z.infer<
  typeof verificationItemResponseSchema
>;
