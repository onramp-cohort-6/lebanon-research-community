import { z } from 'zod';

// POST /workspaces/:id/ask: one question across every indexed paper in the club
export const libraryAskRequestSchema = z.object({
  question: z.string().trim().min(3, 'Ask a longer question').max(1000),
});
export type LibraryAskRequest = z.infer<typeof libraryAskRequestSchema>;
