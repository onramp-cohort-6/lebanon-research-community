import { z } from 'zod';
import { paperTypeSchema } from './paper-type.schema';

// A public catalog paper, as listed in collections and returned by search. viewer* fields describe the calling user.
export const paperCardResponseSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  takeaway: z.string().nullable(), // one plain-English sentence; null until written
  authors: z.array(z.object({ id: z.uuid().nullable(), name: z.string() })),
  topic: z.string().nullable(), // slug of its first subtopic's topic; null = untagged
  subtopics: z.array(z.string()), // names
  venue: z.string().nullable(),
  year: z.number().int().nullable(),
  arxivId: z.string().nullable(),
  citationCount: z.number().int().nullable(),
  type: paperTypeSchema.nullable(), // null = not known yet: no label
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
