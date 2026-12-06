import { z } from 'zod';

// What a file is for. Each purpose has its own types, size limit and readers.
export const filePurposeSchema = z.enum([
  'AVATAR',
  'POST_ATTACHMENT',
  'PAPER_PDF',
]);
export type FilePurpose = z.infer<typeof filePurposeSchema>;

const MB = 1024 * 1024;

// Shared by the API (enforced) and the web app (checked before uploading)
export const fileRules: Record<
  FilePurpose,
  { contentTypes: readonly string[]; maxBytes: number }
> = {
  AVATAR: {
    contentTypes: ['image/jpeg', 'image/png', 'image/webp'],
    maxBytes: 5 * MB,
  },
  POST_ATTACHMENT: {
    contentTypes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    maxBytes: 20 * MB,
  },
  PAPER_PDF: { contentTypes: ['application/pdf'], maxBytes: 50 * MB },
};
