import { z } from 'zod';
import { connectionPersonResponseSchema } from './connection-person.response';

// GET /researchers/:id/connections: that person's connections, newest first
export const connectionListResponseSchema = z.object({
  items: z.array(connectionPersonResponseSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
});
export type ConnectionListResponse = z.infer<
  typeof connectionListResponseSchema
>;
