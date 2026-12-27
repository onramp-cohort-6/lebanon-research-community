import { z } from 'zod';

// POST /workspaces/:workspaceId/papers/search: finds the workspace's own
// papers, by the words in them and, when few match, by meaning. That may cost
// an AI call, so it runs when the person submits, not on every keystroke.
// "Quotes" keep words together and -word leaves one out; both stay exact.
export const librarySearchRequestSchema = z.object({
  query: z
    .string()
    .trim()
    .min(2, 'Type at least 2 characters')
    .max(300)
    .refine((q) => !q.includes('\0'), 'Remove the invalid character'), // Postgres text cannot hold it
});
export type LibrarySearchRequest = z.infer<typeof librarySearchRequestSchema>;
