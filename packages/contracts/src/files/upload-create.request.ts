import { z } from 'zod';
import { filePurposeSchema } from './file-purpose.schema';

// Body for POST /files/uploads: asks for a presigned upload URL
export const uploadCreateRequestSchema = z
  .object({
    purpose: filePurposeSchema,
    contentType: z.string().trim().min(3).max(100),
    sizeBytes: z.number().int().positive(),
    fileName: z.string().trim().min(1).max(200),
    // The workspace a PAPER_PDF is for (only its moderators and admins upload
    // one, only its members read it); no other purpose takes one (task-17)
    workspaceId: z.uuid().optional(),
  })
  .refine(
    (body) => (body.purpose === 'PAPER_PDF') === Boolean(body.workspaceId),
    {
      path: ['workspaceId'],
      message:
        'A paper PDF needs its workspace, and only a paper PDF takes one',
    },
  );
export type UploadCreateRequest = z.infer<typeof uploadCreateRequestSchema>;
