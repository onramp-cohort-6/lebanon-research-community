import { z } from 'zod';
import { workspacePaperResponseSchema } from './workspace-paper.response';

// Closest first, one result a paper: its best passage. Empty when nothing in
// the library is close to the question.
export const librarySearchResponseSchema = z.object({
  results: z.array(
    z.object({
      paper: workspacePaperResponseSchema,
      passage: z.object({
        text: z.string(),
        sectionHeading: z.string().nullable(), // null before the first heading
        paragraphId: z.string(), // where it starts in the reader, e.g. "s2p3"
      }),
    }),
  ),
});
export type LibrarySearchResponse = z.infer<typeof librarySearchResponseSchema>;
