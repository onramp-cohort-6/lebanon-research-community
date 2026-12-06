import { z } from 'zod';
import { filePurposeSchema } from './file-purpose.schema';

// Body for POST /files/uploads: asks for a presigned upload URL
export const uploadCreateRequestSchema = z.object({
  purpose: filePurposeSchema,
  contentType: z.string().trim().min(3).max(100),
  sizeBytes: z.number().int().positive(),
  fileName: z.string().trim().min(1).max(200),
});
export type UploadCreateRequest = z.infer<typeof uploadCreateRequestSchema>;
