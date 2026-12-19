import { z } from 'zod';

// Query for DELETE /researchers/:id/connection: what the caller means to
// remove, as their screen showed it (task-66). The API acts only on a pair in
// that state, so a stale screen can never end a connection when it meant to
// withdraw a request, or withdraw a new request when it meant to end a
// connection. Without it, the call withdraws a request, as it always did.
export const connectionRemoveRequestSchema = z.object({
  target: z.enum(['REQUEST', 'CONNECTION']).default('REQUEST'),
});
export type ConnectionRemoveRequest = z.input<
  typeof connectionRemoveRequestSchema
>;
export type ConnectionRemoveQuery = z.output<
  typeof connectionRemoveRequestSchema
>;
