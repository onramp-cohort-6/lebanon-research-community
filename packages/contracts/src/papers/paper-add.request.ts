import { z } from 'zod';

// POST /workspaces/:id/papers. A PDF is uploaded first through
// POST /files/uploads (purpose PAPER_PDF); its fileId is sent here.
export const paperAddRequestSchema = z.discriminatedUnion('source', [
  z.object({
    source: z.enum(['DOI', 'ARXIV']),
    identifier: z.string().trim().min(4, 'Enter a DOI or arXiv ID').max(200),
  }),
  z.object({
    source: z.literal('PDF'),
    fileId: z.uuid('Upload a PDF first'),
  }),
]);
export type PaperAddRequest = z.infer<typeof paperAddRequestSchema>;
