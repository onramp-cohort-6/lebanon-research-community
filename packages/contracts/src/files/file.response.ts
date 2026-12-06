import { z } from 'zod';
import { filePurposeSchema } from './file-purpose.schema';

// Response from POST /files/:id/complete. url is relative to the API: it
// redirects to a short-lived signed link after checking who may read the file.
export const fileResponseSchema = z.object({
  id: z.uuid(),
  purpose: filePurposeSchema,
  contentType: z.string(),
  sizeBytes: z.number().int(),
  originalName: z.string(),
  url: z.string(),
});
export type FileResponse = z.infer<typeof fileResponseSchema>;
