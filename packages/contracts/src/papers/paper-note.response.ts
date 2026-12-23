import { z } from 'zod';
import { dateSchema } from '../common';
import { noteVisibilitySchema } from './paper-note.schema';

export const paperNoteResponseSchema = z.object({
  id: z.uuid(),
  parentId: z.uuid().nullable(),
  // A deleted note that has replies stays as a line: no author, empty body
  isDeleted: z.boolean(),
  author: z.object({ id: z.uuid(), name: z.string() }).nullable(),
  body: z.string(),
  visibility: noteVisibilitySchema,
  paragraphId: z.string().nullable(),
  isPinned: z.boolean(),
  createdAt: dateSchema,
  editedAt: dateSchema.nullable(),
});
export type PaperNoteResponse = z.infer<typeof paperNoteResponseSchema>;

// A top-level note with its replies, oldest first (one level deep)
export const paperNoteThreadSchema = paperNoteResponseSchema.extend({
  replies: z.array(paperNoteResponseSchema),
});
export type PaperNoteThread = z.infer<typeof paperNoteThreadSchema>;
