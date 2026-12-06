import { toast } from 'sonner';
import { ApiError } from '@/lib/api';

/** One toast wording for failed AI calls. */
export function toastAiError(
  e: unknown,
  fallback = 'The AI request did not run. Try again.',
) {
  toast.error(e instanceof ApiError ? e.message : fallback);
}
