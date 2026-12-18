import { z } from 'zod';
import { connectionPageRequestSchema } from './connection-page.request';

// GET /me/connection-requests: requests waiting for me, or that I sent
export const connectionRequestListRequestSchema =
  connectionPageRequestSchema.extend({
    direction: z.enum(['RECEIVED', 'SENT']).default('RECEIVED'),
  });
export type ConnectionRequestListRequest = z.input<
  typeof connectionRequestListRequestSchema
>;
