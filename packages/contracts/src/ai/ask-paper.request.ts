import { z } from 'zod';

// POST /workspaces/:id/papers/:paperId/ask
// `chatId` continues a saved chat (the follow-up knows what was said before);
// without it a new chat starts.
export const askPaperRequestSchema = z.object({
  question: z.string().trim().min(3, 'Ask a longer question').max(1000),
  chatId: z.uuid().optional(),
});
export type AskPaperRequest = z.infer<typeof askPaperRequestSchema>;
