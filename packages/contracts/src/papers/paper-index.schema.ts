import { z } from 'zod';

// AI index progress of one workspace paper
export const paperIndexSchema = z.object({
  status: z.enum(['QUEUED', 'INDEXING', 'INDEXED', 'FAILED']),
  indexedChunks: z.number().int(),
  totalChunks: z.number().int().nullable(),
  failureReason: z.string().nullable(),
  // What was indexed: the uploaded PDF, the arXiv PDF, or only the title and
  // abstract (a DOI paper with no PDF); null until indexing reads it (task-20)
  source: z.enum(['PDF', 'ARXIV_PDF', 'ABSTRACT']).nullable(),
});
export type PaperIndex = z.infer<typeof paperIndexSchema>;
