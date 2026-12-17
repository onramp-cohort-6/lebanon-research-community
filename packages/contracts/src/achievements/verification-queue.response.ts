import { z } from 'zod';
import { institutionSummarySchema } from '../researchers/institution-summary.schema';
import { verificationItemResponseSchema } from './verification-item.response';

export const verificationQueueResponseSchema = z.object({
  items: z.array(verificationItemResponseSchema),
  // Counts for the selected institution, with the type and text filters applied
  counts: z.object({
    pending: z.number().int(),
    verified: z.number().int(),
    rejected: z.number().int(),
  }),
  // The institutions the caller administers
  institutions: z.array(institutionSummarySchema),
});
export type VerificationQueueResponse = z.infer<
  typeof verificationQueueResponseSchema
>;
