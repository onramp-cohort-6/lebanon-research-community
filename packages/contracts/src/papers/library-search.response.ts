import { z } from 'zod';
import { workspacePaperResponseSchema } from './workspace-paper.response';

// Best match first, one result a paper: papers with the words, then papers
// close in meaning. Empty when the library has neither.
export const librarySearchResponseSchema = z.object({
  results: z.array(
    z.object({
      paper: workspacePaperResponseSchema,
      // Null when only the title or the authors matched
      snippet: z
        .object({
          // Plain text in pieces, so highlighting a match needs no HTML; a
          // passage found by meaning is one piece with no match
          parts: z.array(z.object({ text: z.string(), isMatch: z.boolean() })),
          sectionHeading: z.string().nullable(), // null before the first heading
          paragraphId: z.string().nullable(), // where the passage starts in the reader, e.g. "s2p3"; null for a catalog abstract
        })
        .nullable(),
    }),
  ),
});
export type LibrarySearchResponse = z.infer<typeof librarySearchResponseSchema>;
export type LibrarySearchResult = LibrarySearchResponse['results'][number];
