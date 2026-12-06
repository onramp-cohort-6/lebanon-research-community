import { z } from 'zod';
import { dateSchema } from '../common';

const commentBase = z.object({
  id: z.uuid(),
  author: z.object({ id: z.uuid(), name: z.string(), headline: z.string() }),
  body: z.string(),
  createdAt: dateSchema,
});

// A top-level comment with its replies (one level deep)
export const postCommentResponseSchema = commentBase.extend({
  replies: z.array(commentBase),
});
export type PostCommentResponse = z.infer<typeof postCommentResponseSchema>;
export type PostReply = z.infer<typeof commentBase>;
