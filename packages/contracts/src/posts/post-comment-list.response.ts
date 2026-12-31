import { z } from 'zod';
import { postCommentResponseSchema } from './post-comment.response';

// A top-level comment and its replies, oldest first (one level deep)
export const postCommentThreadSchema = postCommentResponseSchema.extend({
  replies: z.array(postCommentResponseSchema),
});
export type PostCommentThread = z.infer<typeof postCommentThreadSchema>;

// GET /posts/:id/comments: 20 threads a page, newest first
export const postCommentListResponseSchema = z.object({
  comments: z.array(postCommentThreadSchema),
  total: z.number().int(), // every comment and reply not deleted
  nextCursor: z.string().nullable(),
});
export type PostCommentListResponse = z.infer<
  typeof postCommentListResponseSchema
>;
