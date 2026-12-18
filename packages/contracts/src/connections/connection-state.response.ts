import { z } from 'zod';
import { connectionStatusSchema } from '../researchers/connection-status.schema';

// What every connection action returns (POST, accept, decline, DELETE on
// /researchers/:id/connection): the caller's relationship to that person now
export const connectionStateResponseSchema = z.object({
  connectionStatus: connectionStatusSchema,
  // That person's number of connections, for the profile header
  connectionCount: z.number().int(),
});
export type ConnectionStateResponse = z.infer<
  typeof connectionStateResponseSchema
>;
