import { z } from 'zod';
import { noteBodySchema, noteVisibilitySchema } from './paper-note.schema';

// POST /workspaces/:id/papers/:paperId/notes
export const paperNoteCreateRequestSchema = z.union([
  z.strictObject({
    body: noteBodySchema,
    visibility: noteVisibilitySchema,
    // The passage it is about: a paragraph id of the reader
    paragraphId: z
      .string()
      .regex(/^s\d{1,4}p\d{1,5}$/, 'Not a passage of the paper')
      .optional(),
  }),
  // A reply takes the visibility of the note it answers
  z.strictObject({ body: noteBodySchema, parentId: z.uuid() }),
]);
export type PaperNoteCreateRequest = z.infer<
  typeof paperNoteCreateRequestSchema
>;
