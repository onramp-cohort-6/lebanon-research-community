import { z } from 'zod';

// Query for GET /workspaces/:workspaceId/papers/search: finds the workspace's
// own papers by the words in them. No AI call, so it may run as one types.
// Every word must appear; "quotes" keep words together, OR and -word work too.
export const libraryKeywordSearchRequestSchema = z.object({
  q: z
    .string()
    .trim()
    .min(2, 'Type at least 2 characters')
    .max(200)
    .refine((q) => !q.includes('\0'), 'Remove the invalid character'), // Postgres text cannot hold it
});
export type LibraryKeywordSearchRequest = z.infer<
  typeof libraryKeywordSearchRequestSchema
>;
