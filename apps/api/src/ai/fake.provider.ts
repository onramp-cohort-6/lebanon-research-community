import { createHash } from 'node:crypto';
import {
  ASK_OUTPUT_MARKER,
  DESCRIBE_OUTPUT_MARKER,
  EMBEDDING_DIMENSIONS,
  MEMORY_OUTPUT_MARKER,
  READING_OUTPUT_MARKER,
} from './ai.constants';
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
      : request.system.includes(ASK_OUTPUT_MARKER)
        ? fakeAskAnswer(last, cutShort)
        : request.system.includes(MEMORY_OUTPUT_MARKER)
          ? FAKE_MEMORY_SUMMARY
          : request.system.includes(DESCRIBE_OUTPUT_MARKER)
            ? fakeDescription(request.system)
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

/** The summary the fake gives for the conversation memory prompt (task-27). */
export const FAKE_MEMORY_SUMMARY =
  'The member asked about the paper and learned its main findings.';

/** The takeaway the fake gives every paper it describes (task-50). */
export const FAKE_TAKEAWAY = 'Fake takeaway of the paper.';

/**
 * A public paper's description (task-50): the first two subtopics the prompt
 * lists, and one that is not in the list, which parsing must drop.
 */
function fakeDescription(system: string): string {
  const slugs = [...system.matchAll(/^- ([a-z0-9-]+):/gm)].map((m) => m[1]);
  return JSON.stringify({
    subtopics: [...slugs.slice(0, 2), 'not-in-the-list'],
    takeaway: FAKE_TAKEAWAY,
  });
}

/**
 * An Ask-this-paper answer (task-27): two points citing the first paragraph id
 * of the `<passages>` block, then one citing a paragraph that is not there,
 * which the service must drop. The line that is not JSON must be skipped.
 */
function fakeAskAnswer(last: string, cutShort: boolean): string {
  const passages = /<passages>([\s\S]*?)<\/passages>/.exec(last)?.[1] ?? '';
  const id = /\[(s\d+p\d+)/.exec(passages)?.[1] ?? 's1p1';
  const lines = [
    JSON.stringify({ text: 'Fake answer, first point.', cite: [id] }),
  ];
  if (!cutShort) {
    lines.push(
      'this line is not an answer',
      JSON.stringify({ text: 'Fake answer, second point.', cite: [id] }),
      JSON.stringify({
        text: 'A point that cites a passage that is not in the paper.',
        cite: ['s99p99'],
      }),
    );
  }
  return `${lines.join('\n')}\n`;
}

/**
 * A unit-length vector: the sum of one seeded vector per word of four letters
 * or more, so two texts that share words are closer than two that do not
 * (the "not answered by the paper" path is testable). A text with no such
 * word is seeded by its whole hash.
 */
export function fakeVector(text: string): number[] {
  const words = text.toLowerCase().match(/[a-z0-9]{4,}/g) ?? [];
  if (words.length === 0) return seededVector(text);
  const sum = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  for (const word of new Set(words)) {
    seededVector(word).forEach((v, i) => {
      sum[i]! += v;
    });
  }
  const norm = Math.hypot(...sum);
  return sum.map((v) => v / norm);
}

/** A unit-length vector seeded by the text's hash. */
function seededVector(text: string): number[] {
  let seed = createHash('sha256').update(text).digest().readUInt32LE(0);
  const values = Array.from({ length: EMBEDDING_DIMENSIONS }, () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32 - 0.5;
  });
  const norm = Math.hypot(...values);
  return values.map((v) => v / norm);
}
