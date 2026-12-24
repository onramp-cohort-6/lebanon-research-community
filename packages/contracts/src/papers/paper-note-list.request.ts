import { z } from 'zod';

// GET /workspaces/:id/papers/:paperId/notes
export const paperNoteListRequestSchema = z.object({
  cursor: z.string().max(200).optional(),
});
export type PaperNoteListRequest = z.infer<typeof paperNoteListRequestSchema>;
