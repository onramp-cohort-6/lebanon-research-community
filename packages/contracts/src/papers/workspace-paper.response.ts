import { z } from 'zod';
import { dateSchema } from '../common';
import { paperIndexSchema } from './paper-index.schema';

export const workspacePaperResponseSchema = z.object({
  id: z.uuid(),
  workspace: z.object({ id: z.uuid(), slug: z.string(), name: z.string() }),
  title: z.string(),
  authors: z.array(z.string()),
  venue: z.string().nullable(),
  year: z.number().int().nullable(),
  doi: z.string().nullable(),
  arxivId: z.string().nullable(),
  isDraft: z.boolean(), // unpublished, private to this workspace
  index: paperIndexSchema,
  ratingAverage: z.number().nullable(),
  noteCount: z.number().int(),
  collections: z.array(z.string()),
  addedBy: z.object({ id: z.uuid(), name: z.string() }),
  addedAt: dateSchema,
});
export type WorkspacePaperResponse = z.infer<
  typeof workspacePaperResponseSchema
>;
