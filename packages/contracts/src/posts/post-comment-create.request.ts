import { z } from 'zod';

// POST /posts/:id/comments
export const postCommentCreateRequestSchema = z.object({
  body: z.string().trim().min(1, 'Write a comment first').max(2000),
  parentId: z.uuid().optional(),
});
export type PostCommentCreateRequest = z.infer<
  typeof postCommentCreateRequestSchema
>;
