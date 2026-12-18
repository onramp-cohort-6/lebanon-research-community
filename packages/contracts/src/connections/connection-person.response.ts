import { z } from 'zod';
import { dateSchema } from '../common';
import { researcherSummaryResponseSchema } from '../researchers/researcher-summary.response';

// One person in a connection list or in the requests page
export const connectionPersonResponseSchema = z.object({
  researcher: researcherSummaryResponseSchema,
  // When the request was sent, or when the two connected
  since: dateSchema,
  // People connected to both the caller and this person
  mutualConnectionCount: z.number().int(),
  // The request to answer: set only in the Received list
  requestId: z.uuid().nullable(),
});
export type ConnectionPersonResponse = z.infer<
  typeof connectionPersonResponseSchema
>;
