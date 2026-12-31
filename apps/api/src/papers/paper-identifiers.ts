import type { PaperIdentifier } from './paper-lookup';

/**
 * One DOI or arXiv id is one Paper row (docs/schema-review.md section 10), so
 * an identifier is normalised before it is looked up or stored: DOIs
 * lower-cased without a link prefix, arXiv ids without their version.
 * Returns null when the text is not a valid identifier of that kind.
 */
export function normalizeDoi(input: string): string | null {
  const doi = input
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .toLowerCase();
  return /^10\.\d{4,9}\/\S+$/.test(doi) ? doi : null;
}

/**
 * A DOI or an arXiv id, whichever the text is, also as a link with or without
 * https://. arXiv's own DOI (10.48550/arXiv.2401.01234) is its arXiv id:
 * Crossref does not hold it, and the paper must not get a second row.
 */
export function parsePaperIdentifier(input: string): PaperIdentifier | null {
  const text = input
    .trim()
    .replace(
      /^(https?:\/\/)?(www\.)?(?=((dx\.)?doi|arxiv)\.org\/)/i,
      'https://',
    );
  const doi = normalizeDoi(text);
  const arxivId = normalizeArxivId(
    doi ? doi.replace(/^10\.48550\/arxiv\./, '') : text,
  );
  if (arxivId) return { kind: 'ARXIV', value: arxivId };
  return doi ? { kind: 'DOI', value: doi } : null;
}

const NEW_ARXIV = /^(\d{4}\.\d{4,5})(v\d+)?$/; // 2401.01234v2
const OLD_ARXIV = /^([a-z-]+(\.[a-z]{2})?\/\d{7})(v\d+)?$/i; // hep-th/9901001v1

export function normalizeArxivId(input: string): string | null {
  const id = input
    .trim()
    .replace(/^https?:\/\/(www\.)?arxiv\.org\/(abs|pdf)\//i, '')
    .replace(/\.pdf$/i, '')
    .replace(/^arxiv:\s*/i, '');
  const modern = NEW_ARXIV.exec(id);
  if (modern) return modern[1]!;
  const old = OLD_ARXIV.exec(id);
  // One spelling, as arXiv writes it: math.GT/0309136
  return old
    ? old[1]!
        .toLowerCase()
        .replace(/\.[a-z]{2}\//, (subject) => subject.toUpperCase())
    : null;
}
