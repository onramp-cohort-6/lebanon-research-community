import { z } from 'zod';

// AI index progress of one workspace paper
export const paperIndexSchema = z.object({
  status: z.enum(['QUEUED', 'INDEXING', 'INDEXED', 'FAILED']),
  indexedChunks: z.number().int(),
  totalChunks: z.number().int().nullable(),
  failureReason: z.string().nullable(),
});
export type PaperIndex = z.infer<typeof paperIndexSchema>;
