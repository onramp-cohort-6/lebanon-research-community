import { z } from 'zod';
import { workspacePaperResponseSchema } from './workspace-paper.response';

// GET /workspaces/:id/papers/:paperId/text
export const paperReaderResponseSchema = z.object({
  paper: workspacePaperResponseSchema,
  paperId: z.uuid().nullable(), // the public catalog paper; null for a draft
  viewerCollectionIds: z.array(z.uuid()), // the caller's lists holding it
  abstract: z.string(),
  sections: z.array(
    z.object({
      number: z.string(), // "3.2"
      heading: z.string(),
      paragraphs: z.array(z.object({ id: z.string(), text: z.string() })),
    }),
  ),
});
export type PaperReaderResponse = z.infer<typeof paperReaderResponseSchema>;
