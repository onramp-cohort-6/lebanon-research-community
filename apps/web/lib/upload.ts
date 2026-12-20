import {
  fileRules,
  type FilePurpose,
  type FileResponse,
  type UploadCreateResponse,
} from '@repo/contracts';
import { API_URL, ApiError, apiPost } from './api';

/** Turns a file path from the API (FileResponse.url, avatarUrl) into a full URL. */
export function fileUrl(path: string): string;
export function fileUrl(path: string | null | undefined): string | undefined;
export function fileUrl(path: string | null | undefined) {
  return path ? `${API_URL}${path}` : undefined;
}

/** The accept attribute for a file input of this purpose. */
export const acceptFor = (purpose: FilePurpose) =>
  fileRules[purpose].contentTypes.join(',');

/**
 * Uploads a file straight to object storage: ask the API for a signed URL,
 * PUT the bytes there, then ask the API to check and keep it. The file never
 * passes through the API.
 */
export async function uploadFile(
  file: File,
  purpose: FilePurpose,
  workspaceId?: string, // required for PAPER_PDF: the library it is for
): Promise<FileResponse> {
  const rules = fileRules[purpose];
  if (!rules.contentTypes.includes(file.type)) {
    throw new ApiError(400, 'This file type is not accepted here.');
  }
  if (file.size > rules.maxBytes) {
    throw new ApiError(
      400,
      `The file is too large. The limit is ${rules.maxBytes / (1024 * 1024)} MB.`,
    );
  }

  const upload = await apiPost<UploadCreateResponse>('/files/uploads', {
    purpose,
    contentType: file.type,
    sizeBytes: file.size,
    fileName: file.name,
    workspaceId,
  });

  const put = await fetch(upload.uploadUrl, {
    method: 'PUT',
    headers: upload.headers,
    body: file,
    // Large PDFs on slow connections need longer than API calls
    signal: AbortSignal.timeout(5 * 60_000),
  }).catch(() => null);
  if (!put?.ok) {
    throw new ApiError(
      502,
      'The upload did not finish. Check your connection and try again.',
    );
  }

  return apiPost<FileResponse>(`/files/${upload.fileId}/complete`);
}
