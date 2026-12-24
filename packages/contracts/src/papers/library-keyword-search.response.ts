import { z } from 'zod';
import { workspacePaperResponseSchema } from './workspace-paper.response';

// Best match first, one result a paper, at most 20.
export const libraryKeywordSearchResponseSchema = z.object({
  results: z.array(
    z.object({
      paper: workspacePaperResponseSchema,
      // Null when only the title or the authors matched
      snippet: z
        .object({
          // Plain text in pieces, so highlighting a match needs no HTML
          parts: z.array(z.object({ text: z.string(), isMatch: z.boolean() })),
          sectionHeading: z.string().nullable(), // null before the first heading
          paragraphId: z.string().nullable(), // where the passage starts in the reader, e.g. "s2p3"; null for a catalog abstract
        })
        .nullable(),
    }),
  ),
});
export type LibraryKeywordSearchResponse = z.infer<
  typeof libraryKeywordSearchResponseSchema
>;
