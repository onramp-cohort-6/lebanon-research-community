import { z } from 'zod';

// POST /workspaces/:workspaceId/papers/semantic-search: finds passages of the
// workspace's own papers by meaning. It costs an AI call, so it runs when the
// person submits, not on every keystroke.
export const librarySearchRequestSchema = z.object({
  query: z.string().trim().min(3, 'Describe what you are looking for').max(300),
});
export type LibrarySearchRequest = z.infer<typeof librarySearchRequestSchema>;
