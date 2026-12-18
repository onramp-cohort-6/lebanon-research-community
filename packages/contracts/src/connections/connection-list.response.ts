import { z } from 'zod';
import { connectionPersonResponseSchema } from './connection-person.response';

// GET /researchers/:id/connections: that person's connections, newest first
export const connectionListResponseSchema = z.object({
  items: z.array(connectionPersonResponseSchema),
  total: z.number().int(),
  // Pass as `cursor` for the next page; null on the last page
  nextCursor: z.string().nullable(),
});
export type ConnectionListResponse = z.infer<
  typeof connectionListResponseSchema
>;
