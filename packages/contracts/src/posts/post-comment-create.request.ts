import { z } from 'zod';

// POST /posts/:id/comments
export const postCommentCreateRequestSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Write a comment first')
    .max(2000)
    .refine((body) => !body.includes('\0'), 'Remove the invalid character'), // Postgres text cannot hold it
  parentId: z.uuid().optional(), // the top-level comment this replies to
});
export type PostCommentCreateRequest = z.infer<
  typeof postCommentCreateRequestSchema
>;
