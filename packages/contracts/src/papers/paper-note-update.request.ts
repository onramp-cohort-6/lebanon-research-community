import { z } from 'zod';
import { noteBodySchema } from './paper-note.schema';

// PATCH /workspaces/:id/papers/:paperId/notes/:noteId, the author only
export const paperNoteUpdateRequestSchema = z.object({ body: noteBodySchema });
export type PaperNoteUpdateRequest = z.infer<
  typeof paperNoteUpdateRequestSchema
>;
