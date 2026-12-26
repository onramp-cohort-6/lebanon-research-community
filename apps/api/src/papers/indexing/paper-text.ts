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

/** How far a numbered heading may jump past the last one (1 to 4, not 8). */
const MAX_SECTION_JUMP = 3;

interface HeadingContext {
  afterBreak: boolean; // the line before ended a sentence, was a heading, or there was none
  lastTop: number; // the top number of the last numbered heading ("3" for 3.2)
  inReferences: boolean;
}

function asHeading(
  line: string,
  context: HeadingContext,
): { number: string; heading: string } | null {
  const text = line.trim();
  if (text.length === 0 || text.length > 80) return null;
  if (NAMED_HEADINGS.test(text)) return { number: '', heading: text };
  // In the references a numbered line is an entry ("1. Smith A"), not a heading
  if (context.inReferences) return null;
  const numbered = NUMBERED_HEADING.exec(text);
  if (!numbered || /[.,;:]$/.test(text) || numbered[2]!.split(' ').length > 10)
    return null;
  // A wrapped body line can start with a number ("8 GPUs were used for
  // training with a"): a real heading follows the end of a sentence, and its
  // number never goes back, nor jumps far ahead (a heading the PDF lost may
  // leave a gap, so a small one is allowed)
  const top = Number(numbered[1]!.split('.')[0]);
  if (!context.afterBreak && !readsLikeTitle(numbered[2]!)) return null;
  if (top < context.lastTop || top > context.lastTop + MAX_SECTION_JUMP)
    return null;
  return { number: numbered[1]!, heading: numbered[2]!.trim() };
}

/** Ends a sentence: . ! or ?, then closing quotes or brackets, then a footnote number. */
const SENTENCE_END = /[.!?][”’"')\]]*\d{0,2}$/;

const FUNCTION_WORDS =
  /^(a|an|the|of|in|on|at|to|for|with|by|from|and|or|but|is|are|was|were|be|that|this|as)$/i;

/**
 * A heading reads like a title: few words starting in lower case ("of",
 * "in our"), and not ending on one like "a" or "with", which a wrapped
 * sentence does ("8 GPUs were used for training with a").
 */
function readsLikeTitle(text: string): boolean {
  const words = text.trim().split(/\s+/);
  const lower = words.filter((w) => /^[a-z]/.test(w)).length;
  return lower <= 3 && !FUNCTION_WORDS.test(words[words.length - 1]!);
}

const PAGE_NUMBER = /^(page\s+)?\d{1,4}(\s+of\s+\d{1,4})?$/i;

/**
 * Drops page furniture so it cannot split a paragraph or a hyphenated word
 * across a page break: page numbers, and a running header or footer (the
 * same first or last line on at least 3 pages and 40% of them).
 */
export function stripFurniture(pages: string[]): string[] {
  const lines = pages.map((page) =>
    page
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !PAGE_NUMBER.test(l)),
  );
  const edgeCount = new Map<string, number>();
  for (const page of lines) {
    for (const edge of new Set([page[0], page[page.length - 1]])) {
      if (edge) edgeCount.set(edge, (edgeCount.get(edge) ?? 0) + 1);
    }
  }
  const furniture = new Set(
    [...edgeCount]
      .filter(([, n]) => n >= 3 && n >= pages.length * 0.4)
      .map(([line]) => line),
  );
  return lines.map((page) => {
    const kept = [...page];
    if (kept.length && furniture.has(kept[0]!)) kept.shift();
    if (kept.length && furniture.has(kept[kept.length - 1]!)) kept.pop();
    return kept.join('\n');
  });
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
  const context: HeadingContext = {
    afterBreak: true,
    lastTop: 0,
    inReferences: false,
  };
  for (const raw of stripFurniture(pages).join('\n').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const heading = asHeading(line, context);
    if (heading) {
      context.afterBreak = true;
      context.inReferences = REFERENCE_HEADINGS.test(heading.heading);
      if (heading.number)
        context.lastTop = Number(heading.number.split('.')[0]);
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
    context.afterBreak = SENTENCE_END.test(line);
    if (context.afterBreak) current.lines.push([]);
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
    // One sentence over the target: cut it at word boundaries, and a single
    // "word" over the target (a URL, text that lost its spaces) by characters
    const maxChars = maxTokens * 4; // estimateTokens: 4 characters a token
    const words = sentence
      .split(' ')
      .flatMap((word) =>
        word.length <= maxChars
          ? [word]
          : (word.match(new RegExp(`.{1,${maxChars}}`, 'g')) ?? [word]),
      );
    let piece = '';
    for (const word of words) {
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
    const fill = (from: number) => {
      let end = from;
      while (end < all.length && joined(from, end + 1) <= options.targetTokens)
        end++;
      return end === from ? from + 1 : end; // a unit is never over the target
    };
    let start = 0;
    let previousEnd = 0;
    while (start < all.length) {
      let end = fill(start);
      // The overlap left no room for a new sentence: this chunk would only
      // repeat the last one, so start after it with no overlap instead
      if (end <= previousEnd) {
        start = previousEnd;
        end = fill(start);
      }
      emit(section.heading, all.slice(start, end));
      previousEnd = end;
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

/**
 * A chunk's text split back into its paragraphs, each with its id, so a prompt
 * can name every paragraph and not only the first and last (task-97). The
 * overlap can start a chunk in the middle of its first paragraph. Null when
 * the text is not made of these paragraphs (cut by other rules).
 */
export function splitChunk(
  sections: ReaderSection[],
  chunk: Pick<PaperChunkDraft, 'text' | 'firstParagraphId' | 'lastParagraphId'>,
  options: ChunkOptions = CHUNK_OPTIONS,
): { id: string; text: string }[] | null {
  const section = sections.find((s) =>
    s.paragraphs.some((p) => p.id === chunk.firstParagraphId),
  );
  if (!section) return null;
  const at = (id: string) => section.paragraphs.findIndex((p) => p.id === id);
  const all = section.paragraphs
    .slice(at(chunk.firstParagraphId), at(chunk.lastParagraphId) + 1)
    .flatMap((p) => units(p, options.targetTokens));

  for (let start = 0; start < all.length; start++) {
    if (all[start]!.paragraphId !== chunk.firstParagraphId) break;
    const parts: { id: string; text: string }[] = [];
    let used = 0; // characters of the chunk matched so far
    for (let i = start; i < all.length; i++) {
      const unit = all[i]!;
      if (!chunk.text.startsWith(unit.text, used)) break;
      const last = parts.at(-1);
      if (last?.id === unit.paragraphId) last.text += ` ${unit.text}`;
      else parts.push({ id: unit.paragraphId, text: unit.text });
      used += unit.text.length + 1; // the space chunkSections joins with
      if (used > chunk.text.length) {
        // Repeated sentences can match too early: the end must fit as well
        if (unit.paragraphId === chunk.lastParagraphId) return parts;
        break;
      }
      if (chunk.text[used - 1] !== ' ') break;
    }
  }
  return null;
}
