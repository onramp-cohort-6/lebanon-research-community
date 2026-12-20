import { z } from 'zod';

// POST /clubs/:slug/join (OPEN joins at once; APPROVAL_REQUIRED creates a request;
// DELETE /clubs/:slug/join cancels that request and takes no body)
export const joinRequestCreateRequestSchema = z.object({
  message: z.string().trim().max(500).optional(),
});
export type JoinRequestCreateRequest = z.infer<
  typeof joinRequestCreateRequestSchema
>;
