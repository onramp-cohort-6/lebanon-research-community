import {
  summaryPointSchema,
  type Citation,
  type SummaryPoint,
} from '@repo/contracts';
import type { ReaderSection } from '../indexing/paper-text';
import { MAX_POINT_CHARS, parseJsonLine } from '../reading/reading-parse';

// Turns the model's streamed answer, one JSON object per line, into points
// whose citations are checked against the retrieved passages (task-27). Pure.

/** A chunk of the paper found for a question. */
export interface Passage {
  id: string; // the paper_chunk row
  text: string;
  sectionHeading: string | null;
  firstParagraphId: string;
  lastParagraphId: string;
  similarity: number;
}

export interface AskPoint {
  point: SummaryPoint;
  /** The chunk behind each of `point.citations`, in the same order. */
  chunkIds: string[];
}

/** The position of each paragraph in the paper, to tell what lies between two ids. */
export function paragraphOrder(sections: ReaderSection[]): Map<string, number> {
  const order = new Map<string, number>();
  for (const section of sections) {
    for (const p of section.paragraphs) order.set(p.id, order.size);
  }
  return order;
}

/**
 * One checked point, or null when the line is not one or has no text. A cited
 * id counts only if its paragraph lies inside a retrieved passage (between the
 * passage's first and last paragraph); any other is dropped, never shown.
 */
export function toAskPoint(
  line: string,
  passages: Passage[],
  paragraphs: Map<string, Citation>,
  order: Map<string, number>,
): AskPoint | null {
  const raw = parseJsonLine(line);
  if (!raw || typeof raw.text !== 'string') return null;
  const text = raw.text.trim().slice(0, MAX_POINT_CHARS).trim();
  if (!text) return null;
  const seen = new Set<string>();
  const citations: Citation[] = [];
  const chunkIds: string[] = [];
  for (const id of Array.isArray(raw.cite) ? (raw.cite as unknown[]) : []) {
    if (typeof id !== 'string' || seen.has(id)) continue;
    const at = order.get(id);
    const citation = paragraphs.get(id);
    if (at === undefined || !citation) continue;
    const passage = passages.find((p) => {
      const first = order.get(p.firstParagraphId);
      const last = order.get(p.lastParagraphId);
      return (
        first !== undefined && last !== undefined && first <= at && at <= last
      );
    });
    if (!passage) continue;
    seen.add(id);
    citations.push(citation);
    chunkIds.push(passage.id);
  }
  // The shape the stream and the saved chat promise, checked by the shared schema
  const point = summaryPointSchema.safeParse({ text, citations });
  return point.success ? { point: point.data, chunkIds } : null;
}
