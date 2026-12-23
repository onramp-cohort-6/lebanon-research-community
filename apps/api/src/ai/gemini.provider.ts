import { Logger } from '@nestjs/common';
import {
  ApiError,
  FinishReason,
  GoogleGenAI,
  type EmbedContentResponse,
  type GoogleGenAIOptions,
} from '@google/genai';
import {
  CHAT_MODEL,
  EMBEDDING_DIMENSIONS,
  EMBEDDING_MODEL,
} from './ai.constants';
import {
  AiProviderError,
  estimateTokens,
  type AiProvider,
  type ChatEvent,
  type ChatRequest,
  type EmbedResult,
} from './ai-provider';

// The Gemini API takes at most 100 texts in one embedding request
const EMBED_BATCH = 100;

// Finish reasons that mean Gemini blocked the answer; STOP is a normal end
const REFUSAL_REASONS = new Set<FinishReason>([
  FinishReason.SAFETY,
  FinishReason.PROHIBITED_CONTENT,
  FinishReason.SPII,
  FinishReason.BLOCKLIST,
]);

// A hung request must not hold the user's request open forever. The SDK arms
// this per attempt and keeps it armed while a streamed answer is read, so it
// also bounds a whole chat answer.
export const GEMINI_TIMEOUT_MS = 60_000;

/**
 * The client's network rules. The SDK retries 408, 429 and 5xx with
 * exponential backoff and jitter, and only on the HTTP status: once a chat
 * answer has started streaming, a failure is never retried (the user has
 * already seen part of it), so the retry only happens before the first chunk.
 */
export function geminiClientOptions(apiKey: string): GoogleGenAIOptions {
  return {
    apiKey,
    httpOptions: {
      timeout: GEMINI_TIMEOUT_MS,
      retryOptions: {
        attempts: 3, // the first try and two retries
        initialDelay: 1, // seconds
        maxDelay: 8,
        expBase: 2,
        jitter: 1,
      },
    },
  };
}

/** The only code that talks to Google's Gemini API (task-7). */
export class GeminiAiProvider implements AiProvider {
  readonly name = 'gemini' as const;
  private readonly logger = new Logger(GeminiAiProvider.name);
  private readonly client: Pick<GoogleGenAI, 'models'>;

  // Tests pass a stand-in client, so no test reaches Google
  constructor(apiKey: string, client?: Pick<GoogleGenAI, 'models'>) {
    this.client = client ?? new GoogleGenAI(geminiClientOptions(apiKey));
  }

  async embed(
    texts: string[],
    kind: 'document' | 'query',
  ): Promise<EmbedResult> {
    const vectors: number[][] = [];
    // The embedding endpoint reports no token count: estimated
    let doneTokens = 0;
    for (let start = 0; start < texts.length; start += EMBED_BATCH) {
      const batch = texts.slice(start, start + EMBED_BATCH);
      let response: EmbedContentResponse;
      try {
        response = await this.call('embed', () =>
          this.client.models.embedContent({
            model: EMBEDDING_MODEL,
            contents: batch,
            config: {
              outputDimensionality: EMBEDDING_DIMENSIONS,
              taskType:
                kind === 'query' ? 'RETRIEVAL_QUERY' : 'RETRIEVAL_DOCUMENT',
            },
          }),
        );
      } catch (error) {
        // Earlier batches were billed: carry their usage with the failure
        const sorted = toProviderError('embed', error);
        throw new AiProviderError(sorted.status, sorted.message, sorted.cause, {
          inputTokens: doneTokens,
          outputTokens: 0,
        });
      }
      doneTokens += batch.reduce((sum, t) => sum + estimateTokens(t), 0);
      for (const embedding of response.embeddings ?? []) {
        vectors.push(normalize(embedding.values ?? []));
      }
    }
    if (
      vectors.length !== texts.length ||
      vectors.some((v) => v.length !== EMBEDDING_DIMENSIONS)
    ) {
      throw new AiProviderError(
        'ERROR',
        `Gemini returned ${vectors.length} vectors for ${texts.length} texts, expected ${EMBEDDING_DIMENSIONS} numbers each`,
        undefined,
        // Every batch was answered, so every batch was billed
        { inputTokens: doneTokens, outputTokens: 0 },
      );
    }
    return { vectors, usage: { inputTokens: doneTokens, outputTokens: 0 } };
  }

  async *streamChat(request: ChatRequest): AsyncIterable<ChatEvent> {
    const stream = await this.call('chat', () =>
      this.client.models.generateContentStream({
        model: CHAT_MODEL,
        contents: request.messages.map((m) => ({
          role: m.role,
          parts: [{ text: m.text }],
        })),
        config: {
          systemInstruction: request.system,
          maxOutputTokens: request.maxOutputTokens,
          temperature: request.temperature,
        },
      }),
    );

    let inputTokens: number | undefined;
    let outputTokens: number | undefined;
    let written = '';
    let lastReason: FinishReason | undefined;
    try {
      for await (const chunk of stream) {
        if (chunk.promptFeedback?.blockReason) {
          throw new AiProviderError(
            'REFUSED',
            `Gemini blocked the prompt: ${chunk.promptFeedback.blockReason}`,
          );
        }
        const reason = chunk.candidates?.[0]?.finishReason;
        if (reason && REFUSAL_REASONS.has(reason)) {
          throw new AiProviderError(
            'REFUSED',
            `Gemini stopped the answer: ${reason}`,
          );
        }
        if (reason) lastReason = reason;
        const meta = chunk.usageMetadata;
        if (meta?.promptTokenCount !== undefined) {
          inputTokens = meta.promptTokenCount;
          // Thinking tokens are billed as output
          outputTokens =
            (meta.candidatesTokenCount ?? 0) + (meta.thoughtsTokenCount ?? 0);
        }
        const text = chunk.text;
        if (text) {
          written += text;
          yield { type: 'text', text };
        }
      }
    } catch (error) {
      throw toProviderError('chat', error);
    }

    yield {
      type: 'done',
      usage: {
        inputTokens:
          inputTokens ??
          estimateTokens(
            request.system + request.messages.map((m) => m.text).join(''),
          ),
        outputTokens: outputTokens ?? estimateTokens(written),
      },
      complete: lastReason === FinishReason.STOP,
    };
  }

  private async call<T>(what: string, run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      const sorted = toProviderError(what, error);
      this.logger.warn(
        `Gemini ${what} failed (${sorted.status}): ${sorted.message}`,
      );
      throw sorted;
    }
  }
}

/** Sorts a failure into the status ai_run records. */
export function toProviderError(what: string, error: unknown): AiProviderError {
  if (error instanceof AiProviderError) return error;
  if (error instanceof ApiError) {
    const status = error.status === 429 ? 'RATE_LIMITED' : 'ERROR';
    return new AiProviderError(
      status,
      `Gemini ${what}: HTTP ${error.status}`,
      error,
    );
  }
  const message = error instanceof Error ? error.message : String(error);
  return new AiProviderError('ERROR', `Gemini ${what}: ${message}`, error);
}

// Shortened Gemini vectors are not unit length; cosine search expects them to be
function normalize(values: number[]): number[] {
  const norm = Math.hypot(...values);
  return norm === 0 ? values : values.map((v) => v / norm);
}
