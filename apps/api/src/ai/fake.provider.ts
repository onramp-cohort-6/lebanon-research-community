import { createHash } from 'node:crypto';
import { EMBEDDING_DIMENSIONS, READING_OUTPUT_MARKER } from './ai.constants';
import {
  estimateTokens,
  type AiProvider,
  type ChatEvent,
  type ChatRequest,
  type EmbedResult,
} from './ai-provider';

/**
 * A reading prompt whose last user message holds this marker gets an answer
 * that stops after the first heading's point and says it did not finish, so
 * tests can reach the cut-short path with no model (task-22).
 */
export const FAKE_CUT_SHORT_MARKER = '[[fake: cut short]]';

/**
 * A stand-in for Gemini: no network, no key, no cost. The same text always
 * gives the same vector, so search tests are repeatable, and answers stream
 * in a few pieces like the real one.
 */
export class FakeAiProvider implements AiProvider {
  readonly name = 'fake' as const;

  /**
   * The chat requests this process received, newest last (at most 200), so a
   * test can count calls and read what a prompt held. Only the fake keeps
   * them: it never runs in production (env.ts).
   */
  static readonly chatRequests: ChatRequest[] = [];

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
    FakeAiProvider.chatRequests.push(request);
    if (FakeAiProvider.chatRequests.length > 200) {
      FakeAiProvider.chatRequests.shift();
    }
    const last = request.messages.at(-1)?.text ?? '';
    const cutShort = last.includes(FAKE_CUT_SHORT_MARKER);
    const full = request.system.includes(READING_OUTPUT_MARKER)
      ? fakeReadingAnswer(request.system, last, cutShort)
      : `Fake answer to: ${last.slice(0, 80)}`;
    // Stops at the cap, as a real model does (about 4 characters a token)
    const answer = request.maxOutputTokens
      ? full.slice(0, request.maxOutputTokens * 4)
      : full;
    for (const piece of answer.match(/[\s\S]{1,16}/g) ?? []) {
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
      complete: !cutShort,
    };
  }
}

/**
 * A reading mode's answer (task-22): one JSON point per heading the prompt
 * names, citing the paper's first paragraphs, plus a line that is not JSON and
 * a point citing a paragraph that does not exist, which parsing must drop.
 */
function fakeReadingAnswer(
  system: string,
  paper: string,
  cutShort: boolean,
): string {
  const headings = (
    /Use these headings, in this order: ([^.]+)\./.exec(system)?.[1] ?? ''
  )
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean);
  const ids = [...paper.matchAll(/\[(s\d+p\d+)\]/g)].map((m) => m[1]);
  const lines = headings.slice(0, cutShort ? 1 : undefined).map((heading) =>
    JSON.stringify({
      heading,
      text: `Fake ${heading.toLowerCase()} point.`,
      cite: ids.slice(0, 2),
    }),
  );
  if (!cutShort) {
    lines.splice(1, 0, 'this line is not an answer');
    lines.splice(
      2,
      0,
      JSON.stringify({
        heading: headings[0],
        text: 'A point that cites a passage that is not in the paper.',
        cite: ['s99p99'],
      }),
    );
  }
  return `${lines.join('\n')}\n`;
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
