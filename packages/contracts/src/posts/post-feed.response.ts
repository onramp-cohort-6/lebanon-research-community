import { z } from 'zod';
import { postResponseSchema } from './post.response';

// GET /posts and GET /me/saved-posts
export const postFeedResponseSchema = z.object({
  posts: z.array(postResponseSchema),
  nextCursor: z.string().nullable(),
});
export type PostFeedResponse = z.infer<typeof postFeedResponseSchema>;
