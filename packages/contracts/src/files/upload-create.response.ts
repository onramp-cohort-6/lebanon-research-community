import { z } from 'zod';

// Response from POST /files/uploads. PUT the bytes to uploadUrl with exactly
// these headers, then call POST /files/:fileId/complete.
export const uploadCreateResponseSchema = z.object({
  fileId: z.uuid(),
  uploadUrl: z.url(),
  headers: z.record(z.string(), z.string()),
  expiresAt: z.iso.datetime(),
});
export type UploadCreateResponse = z.infer<typeof uploadCreateResponseSchema>;
