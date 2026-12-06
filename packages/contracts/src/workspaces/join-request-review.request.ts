import { z } from 'zod';

// PATCH /workspaces/:id/join-requests/:requestId (workspace admins only)
export const joinRequestReviewRequestSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
});
export type JoinRequestReviewRequest = z.infer<
  typeof joinRequestReviewRequestSchema
>;
