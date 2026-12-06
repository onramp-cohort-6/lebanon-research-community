import { z } from 'zod';
import { dateSchema } from '../common';

export const libraryCitationSchema = z.object({
  paperId: z.uuid(),
  paperTitle: z.string(),
  sectionNumber: z.string(),
});
export type LibraryCitation = z.infer<typeof libraryCitationSchema>;

export const libraryAskResponseSchema = z.object({
  answer: z.array(
    z.object({ text: z.string(), citations: z.array(libraryCitationSchema) }),
  ),
  // False when no passage was close enough: the model says so instead of guessing
  grounded: z.boolean(),
  remainingQuestions: z.number().int(),
  resetsAt: dateSchema,
});
export type LibraryAskResponse = z.infer<typeof libraryAskResponseSchema>;
