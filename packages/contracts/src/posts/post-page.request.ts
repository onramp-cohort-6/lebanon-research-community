import { z } from 'zod';

// Query for GET /posts/:id/comments and GET /me/saved-posts: no `cursor` for
// the first page, then the `nextCursor` of the page before
export const postPageRequestSchema = z.object({
  cursor: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,200}$/)
    .optional(),
});
export type PostPageRequest = z.infer<typeof postPageRequestSchema>;
