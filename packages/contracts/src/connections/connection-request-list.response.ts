import { z } from 'zod';
import { connectionListResponseSchema } from './connection-list.response';

// GET /me/connection-requests: one direction's page, and both directions'
// totals for the tabs and the account menu badge
export const connectionRequestListResponseSchema =
  connectionListResponseSchema.extend({
    counts: z.object({
      received: z.number().int(),
      sent: z.number().int(),
    }),
  });
export type ConnectionRequestListResponse = z.infer<
  typeof connectionRequestListResponseSchema
>;
