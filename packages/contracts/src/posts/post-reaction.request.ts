import { z } from 'zod';
import { postReactionTypeSchema } from './post-reaction-type.schema';

// PUT /posts/:id/reaction (DELETE removes it). One reaction per user.
export const postReactionRequestSchema = z.object({
  type: postReactionTypeSchema,
});
export type PostReactionRequest = z.infer<typeof postReactionRequestSchema>;
