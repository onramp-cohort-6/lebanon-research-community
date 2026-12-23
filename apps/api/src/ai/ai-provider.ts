// The one interface every model call goes through. The Gemini provider is
// used when GEMINI_API_KEY is set; the fake one otherwise (tests, and
// laptops without a key). Features never import a provider directly: they
// call AiService, which meters every call in ai_run.

export type AiRunStatusName = 'OK' | 'ERROR' | 'RATE_LIMITED' | 'REFUSED';

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

export interface ChatRequest {
  system: string;
  messages: ChatMessage[];
  /** The most tokens the answer may use; the provider stops there. */
  maxOutputTokens?: number;
  /** Sampling randomness, 0 to 2; low for factual answers. Provider default when unset. */
  temperature?: number;
}

/** Token counts the provider reports; estimated when it reports none. */
export interface Usage {
  inputTokens: number;
  outputTokens: number;
}

export interface EmbedResult {
  vectors: number[][];
  usage: Usage;
}

/**
 * One piece of a streamed answer; the last event carries the usage.
 * `complete` is true when the model stopped on its own (Gemini finish reason
 * STOP), false when it stopped at the token limit, for recitation or with no
 * reason: the answer may then end in the middle.
 */
export type ChatEvent =
  | { type: 'text'; text: string }
  | { type: 'done'; usage: Usage; complete: boolean };

export interface AiProvider {
  readonly name: 'gemini' | 'fake';
  embed(texts: string[], kind: 'document' | 'query'): Promise<EmbedResult>;
  streamChat(request: ChatRequest): AsyncIterable<ChatEvent>;
}

/** A provider failure, already sorted into the ai_run status it records. */
export class AiProviderError extends Error {
  constructor(
    readonly status: Exclude<AiRunStatusName, 'OK'>,
    message: string,
    readonly cause?: unknown,
    // Billable work done before the failure (embedding batches that succeeded)
    readonly partialUsage?: Usage,
  ) {
    super(message);
    this.name = 'AiProviderError';
  }
}

/** The message of the error AiService throws for an unfinished answer. */
export const ANSWER_CUT_SHORT = 'The answer stopped before the end.';

/** About four characters a token: used only when the provider sends no count. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
