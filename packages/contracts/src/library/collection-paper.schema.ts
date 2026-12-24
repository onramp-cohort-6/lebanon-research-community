import { z } from 'zod';
import { dateSchema } from '../common';

// A public catalog paper as it sits in one of the caller's reading lists
export const collectionPaperSchema = z.object({
  id: z.uuid(), // the public paper's id
  title: z.string(),
  authors: z.array(z.string()),
  venue: z.string().nullable(),
  year: z.number().int().nullable(),
  arxivId: z.string().nullable(),
  doi: z.string().nullable(),
  addedAt: dateSchema,
  // Copies in clubs the caller is a member of
  workspaceCopies: z.array(
    z.object({
      workspaceSlug: z.string(),
      workspaceName: z.string(),
      workspacePaperId: z.uuid(),
    }),
  ),
});
export type CollectionPaper = z.infer<typeof collectionPaperSchema>;
