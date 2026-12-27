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
  topics: z.array(z.string()), // slugs; empty for a draft or an untagged paper
  isDraft: z.boolean(), // unpublished, private to this workspace
  // Details of a paper added by DOI or arXiv id are looked up in the
  // background: PENDING until then, NOT_FOUND for an id that does not exist,
  // FAILED when the lookup service could not answer. Null for a draft.
  lookupStatus: z.enum(['PENDING', 'FOUND', 'NOT_FOUND', 'FAILED']).nullable(),
  pdfUrl: z.string().nullable(), // GET /files/:id/content, members only
  index: paperIndexSchema,
  ratingAverage: z.number().nullable(),
  noteCount: z.number().int(),
  collections: z.array(z.string()),
  addedBy: z.object({ id: z.uuid(), name: z.string() }).nullable(), // null once that account is deleted
  addedAt: dateSchema,
});
export type WorkspacePaperResponse = z.infer<
  typeof workspacePaperResponseSchema
>;
