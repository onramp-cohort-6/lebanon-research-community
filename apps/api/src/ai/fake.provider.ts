import { createHash } from 'node:crypto';
import { EMBEDDING_DIMENSIONS } from './ai.constants';
import {
  estimateTokens,
  type AiProvider,
  type ChatEvent,
  type ChatRequest,
  type EmbedResult,
} from './ai-provider';

/**
 * A stand-in for Gemini: no network, no key, no cost. The same text always
 * gives the same vector, so search tests are repeatable, and answers stream
 * in a few pieces like the real one.
 */
export class FakeAiProvider implements AiProvider {
  readonly name = 'fake' as const;

  embed(texts: string[]): Promise<EmbedResult> {
    return Promise.resolve({
      vectors: texts.map(fakeVector),
      usage: {
        inputTokens: texts.reduce((sum, t) => sum + estimateTokens(t), 0),
        outputTokens: 0,
      },
    });
  }

  async *streamChat(request: ChatRequest): AsyncIterable<ChatEvent> {
    const last = request.messages.at(-1)?.text ?? '';
    const answer = `Fake answer to: ${last.slice(0, 80)}`;
    for (const piece of answer.match(/.{1,16}/g) ?? []) {
      yield { type: 'text', text: piece };
      await Promise.resolve();
    }
    yield {
      type: 'done',
      usage: {
        inputTokens: estimateTokens(
          request.system + request.messages.map((m) => m.text).join(''),
        ),
        outputTokens: estimateTokens(answer),
      },
    };
  }
}

/** A unit-length vector seeded by the text's hash. */
export function fakeVector(text: string): number[] {
  let seed = createHash('sha256').update(text).digest().readUInt32LE(0);
  const values = Array.from({ length: EMBEDDING_DIMENSIONS }, () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32 - 0.5;
  });
  const norm = Math.hypot(...values);
  return values.map((v) => v / norm);
}
