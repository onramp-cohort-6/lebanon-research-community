import { z } from 'zod';
import { dateSchema } from '../common';

// A public catalog paper, as attached to posts, listed in collections and
// returned by search. viewer* fields describe the calling user.
export const paperCardResponseSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  takeaway: z.string(), // one plain-English sentence
  authors: z.array(z.object({ id: z.uuid().nullable(), name: z.string() })),
  institutions: z.array(z.string()), // short names, e.g. "AUB"
  topic: z.string(), // topic slug
  subtopics: z.array(z.string()),
  venue: z.string().nullable(),
  year: z.number().int().nullable(),
  arxivId: z.string().nullable(),
  publishedAt: dateSchema,
  citationCount: z.number().int().nullable(),
  postCount: z.number().int(), // public posts that attach this paper
  viewerCollectionIds: z.array(z.uuid()), // empty = not in any reading list
  // Private copies the caller can open with AI help
  workspaceCopies: z.array(
    z.object({
      workspaceSlug: z.string(),
      workspaceName: z.string(),
      workspacePaperId: z.uuid(),
    }),
  ),
});
export type PaperCardResponse = z.infer<typeof paperCardResponseSchema>;
