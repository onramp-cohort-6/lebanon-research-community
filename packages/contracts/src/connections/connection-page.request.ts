import { z } from 'zod';

// Page through a list of people (GET /researchers/:id/connections and
// GET /me/connection-requests): no cursor for the first page, then the
// `nextCursor` of the page before. Keyset paging, so answering a request
// never makes the next page skip or repeat someone.
export const connectionPageRequestSchema = z.object({
  cursor: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,200}$/)
    .optional(),
});
export type ConnectionPageRequest = z.input<typeof connectionPageRequestSchema>;
