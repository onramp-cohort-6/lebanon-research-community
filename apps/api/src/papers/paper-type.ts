import type { PaperType } from '@repo/contracts';

/** Crossref's record types (https://api.crossref.org/types) that are papers. */
const CROSSREF: Record<string, PaperType> = {
  'journal-article': 'PUBLISHED_PAPER',
  'proceedings-article': 'PUBLISHED_PAPER',
  'book-chapter': 'PUBLISHED_PAPER',
  'book-section': 'PUBLISHED_PAPER',
  'book-part': 'PUBLISHED_PAPER',
  'reference-entry': 'PUBLISHED_PAPER',
  book: 'PUBLISHED_PAPER',
  monograph: 'PUBLISHED_PAPER',
  'edited-book': 'PUBLISHED_PAPER',
  'reference-book': 'PUBLISHED_PAPER',
  'posted-content': 'PREPRINT',
  report: 'REPORT',
  'report-component': 'REPORT',
  standard: 'REPORT',
  dissertation: 'THESIS',
};

/**
 * Places anyone can upload to, whatever a record there calls itself: SSRN has
 * 242,108 preprints recorded as journal articles (Crossref, 2026-12-31).
 */
const REPOSITORIES = [
  '10.2139/', // SSRN
  '10.5281/', // Zenodo
  '10.6084/', // figshare
  '10.17605/', // OSF
  '10.48550/', // arXiv
];

/** Null when the record says nothing we know: no label is better than a wrong one. */
export function paperTypeOf(
  doi: string,
  crossrefType: string | undefined,
): PaperType | null {
  const type =
    !crossrefType || crossrefType === 'other'
      ? null
      : (CROSSREF[crossrefType] ?? 'OTHER');
  const inRepository = REPOSITORIES.some((prefix) => doi.startsWith(prefix));
  return inRepository && (type === null || type === 'PUBLISHED_PAPER')
    ? 'PREPRINT'
    : type;
}
