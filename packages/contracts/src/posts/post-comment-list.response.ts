import { z } from 'zod';
import { postCommentResponseSchema } from './post-comment.response';

// GET /posts/:id/comments, oldest first
export const postCommentListResponseSchema = z.object({
  comments: z.array(postCommentResponseSchema),
  total: z.number().int(),
});
export type PostCommentListResponse = z.infer<
  typeof postCommentListResponseSchema
>;
