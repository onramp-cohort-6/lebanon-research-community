import { estimateTokens } from '../../ai/ai-provider';

// Turns a paper's extracted text into the reader's sections and paragraphs,
// then into the chunks indexing embeds (task-20, PROJECT_CONTEXT.md 4.6).
// Pure functions, so every rule here is unit tested.

export interface ReaderParagraph {
  id: string; // "s2p3": section 2, paragraph 3; citations point at these
  text: string;
}

export interface ReaderSection {
  number: string; // "3.2", or "" for a named heading or the front matter
  heading: string; // "" for the front matter before the first heading
  isReferences: boolean; // shown in the reader, never indexed
  paragraphs: ReaderParagraph[];
}

export interface PaperChunkDraft {
  position: number;
  sectionHeading: string | null;
  firstParagraphId: string;
  lastParagraphId: string;
  text: string;
  tokenCount: number;
}

export interface ChunkOptions {
  targetTokens: number; // a chunk holds at most this many (estimated)
  overlapTokens: number; // repeated from the end of the chunk before
}

/** About 800 tokens a chunk, 100 of them repeated (decided for task-20). */
export const CHUNK_OPTIONS: ChunkOptions = {
  targetTokens: 800,
  overlapTokens: 100,
};

const NAMED_HEADINGS =
  /^(abstract|introduction|background|related work|method(s|ology)?|approach|experiments?|results|evaluation|discussion|conclusions?|limitations|future work|acknowledge?ments?|references|bibliography|appendix(\s+[a-z])?)$/i;
const REFERENCE_HEADINGS = /^(references|bibliography)$/i;
// "3.2 Attention", "1 Introduction", "4. Results": a number, then a short
// title that starts with a capital and does not end like a sentence
const NUMBERED_HEADING = /^(\d{1,2}(?:\.\d{1,2}){0,3})\.?\s+([A-Z][^]{0,78})$/;

function asHeading(line: string): { number: string; heading: string } | null {
  const text = line.trim();
  if (text.length === 0 || text.length > 80) return null;
  if (NAMED_HEADINGS.test(text)) return { number: '', heading: text };
  const numbered = NUMBERED_HEADING.exec(text);
  if (numbered && !/[.,;:]$/.test(text) && numbered[2]!.split(' ').length <= 10)
    return { number: numbered[1]!, heading: numbered[2]!.trim() };
  return null;
}

/** Joins wrapped lines, mending words hyphenated across a line break. */
function joinLines(lines: string[]): string {
  return lines
    .reduce((text, line) => {
      const next = line.trim();
      if (!text) return next;
      // "to-" + "tal" is "total"; a dash between two words stays
      if (/[a-z]-$/.test(text) && /^[a-z]/.test(next))
        return text.slice(0, -1) + next;
      return `${text} ${next}`;
    }, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits the text of each page into sections at headings, and each section
 * into paragraphs: a line ending a sentence closes a paragraph. PDF text has
 * no paragraph marks, so this is a heuristic; it errs towards longer
 * paragraphs, which only makes a citation highlight a little more text.
 */
export function toSections(pages: string[]): ReaderSection[] {
  const sections: { head: ReaderSection; lines: string[][] }[] = [
    {
      head: { number: '', heading: '', isReferences: false, paragraphs: [] },
      lines: [[]],
    },
  ];
  for (const raw of pages.join('\n').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const heading = asHeading(line);
    if (heading) {
      sections.push({
        head: {
          ...heading,
          isReferences: REFERENCE_HEADINGS.test(heading.heading),
          paragraphs: [],
        },
        lines: [[]],
      });
      continue;
    }
    const current = sections[sections.length - 1]!;
    const paragraph = current.lines[current.lines.length - 1]!;
    paragraph.push(line);
    if (/[.!?]["')\]]?$/.test(line)) current.lines.push([]);
  }

  return sections
    .map(({ head, lines }) => ({
      ...head,
      paragraphs: lines.map(joinLines).filter((text) => text.length > 0),
    }))
    .filter((s, i) => i > 0 || s.paragraphs.length > 0)
    .map((s, index) => ({
      ...s,
      paragraphs: s.paragraphs.map((text, p) => ({
        id: `s${index}p${p}`,
        text,
      })),
    }));
}

interface Unit {
  paragraphId: string;
  text: string;
  tokens: number;
}

/** A paragraph's sentences; a sentence longer than the target is cut. */
function units(paragraph: ReaderParagraph, maxTokens: number): Unit[] {
  // A sentence ends at . ! or ? followed by a space: "10.5555" and "3.2"
  // stay whole
  const sentences = paragraph.text.split(/(?<=[.!?]["')\]]?)\s+/);
  const out: Unit[] = [];
  for (const sentence of sentences.map((s) => s.trim()).filter(Boolean)) {
    if (estimateTokens(sentence) <= maxTokens) {
      out.push({
        paragraphId: paragraph.id,
        text: sentence,
        tokens: estimateTokens(sentence),
      });
      continue;
    }
    // One sentence over the target: cut it at word boundaries
    let piece = '';
    for (const word of sentence.split(' ')) {
      const next = piece ? `${piece} ${word}` : word;
      if (estimateTokens(next) > maxTokens && piece) {
        out.push({
          paragraphId: paragraph.id,
          text: piece,
          tokens: estimateTokens(piece),
        });
        piece = word;
      } else piece = next;
    }
    if (piece)
      out.push({
        paragraphId: paragraph.id,
        text: piece,
        tokens: estimateTokens(piece),
      });
  }
  return out;
}

/**
 * Packs each section's sentences into chunks of at most `targetTokens`, each
 * starting with the last sentences (up to `overlapTokens`) of the chunk
 * before it in the same section. A chunk never crosses a heading, so it has
 * one section to cite, and the references are left out.
 */
export function chunkSections(
  sections: ReaderSection[],
  options: ChunkOptions = CHUNK_OPTIONS,
): PaperChunkDraft[] {
  const chunks: PaperChunkDraft[] = [];
  const emit = (heading: string, part: Unit[]) => {
    const text = part.map((u) => u.text).join(' ');
    chunks.push({
      position: chunks.length,
      sectionHeading: heading || null,
      firstParagraphId: part[0]!.paragraphId,
      lastParagraphId: part[part.length - 1]!.paragraphId,
      text,
      tokenCount: Math.max(1, estimateTokens(text)),
    });
  };

  for (const section of sections) {
    if (section.isReferences) continue;
    const all = section.paragraphs.flatMap((p) =>
      units(p, options.targetTokens),
    );
    // Sizes are measured on the joined text, spaces included, so a chunk's
    // own estimate never passes the target
    const joined = (from: number, to: number) =>
      estimateTokens(
        all
          .slice(from, to)
          .map((u) => u.text)
          .join(' '),
      );
    let start = 0;
    while (start < all.length) {
      let end = start;
      while (end < all.length && joined(start, end + 1) <= options.targetTokens)
        end++;
      if (end === start) end = start + 1; // a unit is never over the target
      emit(section.heading, all.slice(start, end));
      if (end >= all.length) break;
      // Step back over the last sentences that fit in the overlap, but always
      // move forward at least one sentence
      let back = end;
      while (back - 1 > start && joined(back - 1, end) <= options.overlapTokens)
        back--;
      start = back;
    }
  }
  return chunks;
}
