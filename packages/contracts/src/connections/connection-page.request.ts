import { z } from 'zod';

// Page through a list of people: GET /researchers/:id/connections
export const connectionPageRequestSchema = z.object({
  page: z.coerce.number<number>().int().min(1).max(1000).default(1),
});
export type ConnectionPageRequest = z.input<typeof connectionPageRequestSchema>;
