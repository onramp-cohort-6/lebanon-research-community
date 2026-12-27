import { z } from 'zod';
import { postResponseSchema } from './post.response';

// PUT and DELETE /posts/:id/reaction
export const postReactionResponseSchema = postResponseSchema.pick({
  reactions: true,
  viewerReaction: true,
});
export type PostReactionResponse = z.infer<typeof postReactionResponseSchema>;
