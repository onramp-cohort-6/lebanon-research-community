import { z } from 'zod';
import { postReactionTypeSchema } from './post-reaction-type.schema';

// PUT /posts/:id/reaction: sets the caller's one reaction, replacing another
export const postReactionRequestSchema = z.object({
  type: postReactionTypeSchema,
});
export type PostReactionRequest = z.infer<typeof postReactionRequestSchema>;
