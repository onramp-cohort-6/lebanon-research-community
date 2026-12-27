import { z } from 'zod';
import { dateSchema } from '../common';

// POST /posts/:id/comments
export const postCommentResponseSchema = z.object({
  id: z.uuid(),
  parentId: z.uuid().nullable(), // null = a top-level comment
  isDeleted: z.boolean(), // kept, without its words, for its replies
  author: z
    .object({ id: z.uuid(), name: z.string(), headline: z.string() })
    .nullable(), // null once deleted
  body: z.string(),
  createdAt: dateSchema,
  viewerCanDelete: z.boolean(),
});
export type PostCommentResponse = z.infer<typeof postCommentResponseSchema>;
