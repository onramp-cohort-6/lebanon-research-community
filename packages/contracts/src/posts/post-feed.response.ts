import { z } from 'zod';
import { postResponseSchema } from './post.response';

// GET /posts: one page of 20, newest first
export const postFeedResponseSchema = z.object({
  posts: z.array(postResponseSchema),
  // Pass as `cursor` for the next page; null on the last page
  nextCursor: z.string().nullable(),
});
export type PostFeedResponse = z.infer<typeof postFeedResponseSchema>;
