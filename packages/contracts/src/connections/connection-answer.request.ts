import { z } from 'zod';

// POST /researchers/:id/connection/accept and /decline: the request being
// answered, so an answer never lands on a newer request from the same person
export const connectionAnswerRequestSchema = z.object({
  requestId: z.uuid(),
});
export type ConnectionAnswerRequest = z.infer<
  typeof connectionAnswerRequestSchema
>;
