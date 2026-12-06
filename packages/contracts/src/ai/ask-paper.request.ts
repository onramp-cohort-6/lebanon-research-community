import { z } from 'zod';

// POST /workspaces/:id/papers/:paperId/ask
export const askPaperRequestSchema = z.object({
  question: z.string().trim().min(3, 'Ask a longer question').max(1000),
});
export type AskPaperRequest = z.infer<typeof askPaperRequestSchema>;
