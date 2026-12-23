import { HttpException } from '@nestjs/common';
import { ANSWER_CUT_SHORT, AiProviderError } from '../../ai/ai-provider';

// What a failed generation tells the member, and what the log says about it.
// Shared by the reading modes (task-22) and Ask this paper (task-27).

export const GENERIC_FAILURE =
  'The answer could not be generated this time. Try again in a moment.';
export const CUT_SHORT_FAILURE =
  'The answer stopped before the end. Try again.';

/**
 * The message a member may see for a failed model call. A monthly quota
 * refusal is an HttpException whose message may be shown, and so is an answer
 * cut short; the rest stays generic.
 */
export function failureMessage(error: unknown): string {
  if (error instanceof HttpException && error.getStatus() === 429) {
    return error.message;
  }
  if (error instanceof AiProviderError && error.message === ANSWER_CUT_SHORT) {
    return CUT_SHORT_FAILURE;
  }
  return GENERIC_FAILURE;
}

/**
 * The reason for the log: never the paper or the model's text. A Prisma error
 * message can quote the query's data, so only its name and code are kept.
 */
export function errorText(error: unknown): string {
  if (error instanceof HttpException || error instanceof AiProviderError) {
    return error.message;
  }
  const code = (error as { code?: string } | null)?.code;
  return error instanceof Error
    ? `${error.name}${code ? ` ${code}` : ''}`
    : 'unknown error';
}
