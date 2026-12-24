import type { LibraryKeywordSearchResponse } from '@repo/contracts';

type Snippet = NonNullable<
  LibraryKeywordSearchResponse['results'][number]['snippet']
>;

// Control characters around each match in Postgres's ts_headline: no paper
// needs them, and the query removes any the text holds
export const MATCH_START = '\u0002';
export const MATCH_END = '\u0003';

/** ts_headline's options: up to two short pieces of text around the matches. */
export const HEADLINE_OPTIONS = `StartSel="${MATCH_START}", StopSel="${MATCH_END}", MaxFragments=2, MinWords=12, MaxWords=30, FragmentDelimiter=" … "`;

/** Splits a marked headline into plain and matching pieces. */
export function toSnippetParts(headline: string): Snippet['parts'] {
  return headline
    .split(MATCH_START)
    .flatMap((piece, i) => {
      if (i === 0) return [{ text: piece, isMatch: false }];
      const [match = '', ...rest] = piece.split(MATCH_END);
      return [
        { text: match, isMatch: true },
        { text: rest.join(''), isMatch: false },
      ];
    })
    .filter((part) => part.text !== '');
}
