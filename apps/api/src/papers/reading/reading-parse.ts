import {
  readingPointEventSchema,
  type AiMode,
  type Citation,
  type SummaryPoint,
} from '@repo/contracts';
import type { ReaderSection } from '../indexing/paper-text';
import { READING_HEADINGS } from './reading-prompts';

// Turns the model's streamed answer, one JSON object per line, into points
// whose citations are checked against the paper (task-22). Pure functions.

export const MAX_POINT_CHARS = 1_000;

/**
 * Collects streamed text and hands back each complete line, so a line split
 * across chunks arrives whole. `flush` returns the last line, which has no
 * newline after it.
 */
export class LineSplitter {
  private pending = '';

  push(chunk: string): string[] {
    this.pending += chunk;
    const lines = this.pending.split('\n');
    this.pending = lines.pop() ?? '';
    return lines;
  }

  flush(): string[] {
    const rest = this.pending;
    this.pending = '';
    return [rest];
  }
}

// "[s2p2, s4p0]", "(s3p1–s3p4)" or "[s1p0, s2p1, and s3p2]". Lowercase only, as
// our ids are: S1P1 is a real receptor
const PARAGRAPH_CODES =
  /[[(]\s*s\d+p\d+(?:\s*(?:[,;&–—-]|,?\s*and)\s*s\d+p\d+)*\s*[\])]/g;
// What follows a removed code with no space before it
const CLOSES = /^(?:\s*[.,;:!?)\]}”’]|["'])/;

/**
 * A point's text without the paragraph codes the model writes into it at
 * times, though told not to: they mean nothing to a reader, who gets the
 * citations as links (task-97). Empty when no word is left.
 */
export function pointText(text: string): string {
  let out = '';
  for (const part of text.split(PARAGRAPH_CODES)) {
    const words = part.trim();
    if (!words) continue;
    out += out && !CLOSES.test(part) ? ` ${words}` : words;
  }
  out = out.slice(0, MAX_POINT_CHARS).trim();
  return /[\p{L}\p{N}]/u.test(out) ? out : '';
}

export interface RawPoint {
  heading: string;
  text: string;
  cite: unknown;
}

/** A line as a JSON object; null for a fence line, a blank one or anything else. */
export function parseJsonLine(line: string): Record<string, unknown> | null {
  const trimmed = line.trim();
  // A fence line, or a blank one, is not an answer
  if (!trimmed || trimmed.startsWith('```')) return null;
  let value: unknown;
  try {
    value = JSON.parse(trimmed);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

/** A line as an object with a heading and text; null for anything else. */
export function parseLine(line: string): RawPoint | null {
  const value = parseJsonLine(line);
  if (!value) return null;
  const { heading, text, cite } = value;
  if (typeof heading !== 'string' || typeof text !== 'string') return null;
  return { heading: heading.trim(), text, cite };
}

/** Each paragraph id of the paper and the section it is in. */
export function paragraphIndex(
  sections: ReaderSection[],
): Map<string, Citation> {
  const index = new Map<string, Citation>();
  for (const section of sections) {
    // A named heading has no number: the reader shows its title instead
    const sectionNumber = section.number || section.heading;
    for (const p of section.paragraphs) {
      index.set(p.id, { sectionNumber, paragraphId: p.id });
    }
  }
  return index;
}

/**
 * One checked point, or null when it must be dropped: an unknown heading, no
 * text, or (in SUMMARY) no citation that exists in the paper. Citations that
 * do not exist are removed, never shown.
 */
export function toPoint(
  raw: RawPoint,
  paragraphs: Map<string, Citation>,
  mode: AiMode,
): { heading: string; point: SummaryPoint } | null {
  const heading = READING_HEADINGS[mode].find(
    (h) => h.toLowerCase() === raw.heading.toLowerCase(),
  );
  if (!heading) return null;
  const text = pointText(raw.text);
  if (!text) return null;
  const seen = new Set<string>();
  const citations: Citation[] = [];
  for (const id of Array.isArray(raw.cite) ? (raw.cite as unknown[]) : []) {
    if (typeof id !== 'string' || seen.has(id)) continue;
    const found = paragraphs.get(id);
    if (!found) continue;
    seen.add(id);
    citations.push(found);
  }
  if (mode === 'SUMMARY' && citations.length === 0) return null;
  // The shape the stream and the cache promise, checked by the shared schema
  const checked = readingPointEventSchema.safeParse({
    heading,
    point: { text, citations },
  });
  return checked.success ? checked.data : null;
}

/** The points grouped under their headings, in the mode's order. */
export function toBlocks(
  mode: AiMode,
  points: { heading: string; point: SummaryPoint }[],
): { heading: string; points: SummaryPoint[] }[] {
  return READING_HEADINGS[mode]
    .map((heading) => ({
      heading,
      points: points.filter((p) => p.heading === heading).map((p) => p.point),
    }))
    .filter((block) => block.points.length > 0);
}
