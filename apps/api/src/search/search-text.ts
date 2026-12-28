import { STOP_WORDS } from './index-settings';

/** "Quoted words" or a -word. Not a dash between words, or -5 in a question. */
const PHRASE_OR_EXCLUDED = /"[^"]+"|(^|\s)-[\p{L}"]/u;

/** False for a text of only common or excluded words ("the", "-cedar"). */
function hasWordToFind(q: string): boolean {
  const wanted = q
    .toLowerCase()
    .replace(/(^|\s)-("[^"]*"?|\S+)/g, ' ') // excluded words and phrases
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  return wanted.some((word) => !STOP_WORDS.includes(word));
}

/**
 * Whether Meilisearch would return every document, as it does for "-cedar".
 * Not for "the" or "an" alone: it looks for words that start with the last
 * one, which finds Anna while someone types her name.
 */
export function findsEverything(q: string): boolean {
  return !hasWordToFind(q) && !/^[\p{L}\p{N}\s]+$/u.test(q);
}

/**
 * Whether Meilisearch can answer this text as PostgreSQL's library search
 * would. It has no `OR` (capitals only: a sentence that says "or" is searched
 * by meaning, which PostgreSQL cannot do).
 */
export function engineCanAnswer(q: string): boolean {
  return !/(^|\s)OR(\s|$)/.test(q) && hasWordToFind(q);
}

/** A quoted phrase or an excluded word asks for exact words, not for meaning. */
export function asksForExactWords(q: string): boolean {
  return PHRASE_OR_EXCLUDED.test(q);
}

/**
 * The text for websearch_to_tsquery, which reads a dash between two words as
 * "without the next one": "Cedar - growth" would not find its own title.
 */
export function withoutLooseDashes(q: string): string {
  return q.replace(/(^|\s)-+(?=\s|$)/g, '$1');
}
