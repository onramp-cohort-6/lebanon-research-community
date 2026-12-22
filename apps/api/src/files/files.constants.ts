import type { FilePurpose } from '@repo/contracts';

export const FILES_QUEUE = 'files';
export const FILES_JOBS = { CLEANUP: 'cleanup' };

export const UPLOAD_URL_TTL_SECONDS = 10 * 60;
export const DOWNLOAD_URL_TTL_SECONDS = 15 * 60;
// Upload requests per user per hour
export const UPLOADS_PER_HOUR = 30;
// An upload not completed, an avatar nobody uses, or a paper PDF no paper
// points at is deleted after this
export const ABANDONED_AFTER_MS = 24 * 60 * 60 * 1000;

export const KEY_PREFIX: Record<FilePurpose, string> = {
  AVATAR: 'avatars',
  POST_ATTACHMENT: 'post-attachments',
  PAPER_PDF: 'paper-pdfs',
};

export const EXTENSION: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};
