import { STOP_WORDS } from './index-settings';

const PHRASE_OR_EXCLUDED = /(^|\s)-|"/;

/**
 * Whether Meilisearch can answer this text as PostgreSQL's library search
 * would. It has no `OR` (capitals only: a sentence that says "or" is searched
 * by meaning, which PostgreSQL cannot do), and for a text with nothing to look for ("the",
 * "-cedar") it returns everything instead of nothing: PostgreSQL answers those.
 */
export function engineCanAnswer(q: string): boolean {
  if (/(^|\s)OR(\s|$)/.test(q)) return false;
  const wanted = q
    .toLowerCase()
    .replace(/(^|\s)-("[^"]*"?|\S+)/g, ' ') // excluded words and phrases
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  return wanted.some((word) => !STOP_WORDS.includes(word));
}

/** A quoted phrase or an excluded word asks for exact words, not for meaning. */
export function asksForExactWords(q: string): boolean {
  return PHRASE_OR_EXCLUDED.test(q);
}
