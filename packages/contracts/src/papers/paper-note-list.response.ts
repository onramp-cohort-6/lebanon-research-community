import { z } from 'zod';
import { paperNoteThreadSchema } from './paper-note.response';

export const paperNoteListResponseSchema = z.object({
  pinned: paperNoteThreadSchema.nullable(), // the pinned critique, not repeated in notes
  notes: z.array(paperNoteThreadSchema), // newest first
  nextCursor: z.string().nullable(),
});
export type PaperNoteListResponse = z.infer<typeof paperNoteListResponseSchema>;
