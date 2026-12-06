import { z } from 'zod';

// POST /workspaces/:id/papers (file upload is a separate multipart endpoint)
export const paperAddRequestSchema = z.object({
  source: z.enum(['DOI', 'ARXIV']),
  identifier: z.string().trim().min(4, 'Enter a DOI or arXiv ID').max(200),
});
export type PaperAddRequest = z.infer<typeof paperAddRequestSchema>;
