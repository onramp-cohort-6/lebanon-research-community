import { Logger } from '@nestjs/common';
import {
  ARXIV_URL,
  CROSSREF_URL,
  LOOKUP_TIMEOUT_MS,
  LOOKUP_USER_AGENT,
} from './papers.constants';

export type PaperIdentifier =
  { kind: 'DOI'; value: string } | { kind: 'ARXIV'; value: string };

export interface PaperDetails {
  title: string;
  authors: string[];
  year: number | null;
  venue: string | null;
  abstract: string;
  citationCount: number | null; // null when the source does not count them
}

/** Details found, or null when the identifier does not exist. Throws when the service could not answer. */
export interface PaperLookup {
  lookup(id: PaperIdentifier): Promise<PaperDetails | null>;
}

const clean = (text: string) =>
  text
    .replace(/<[^>]+>/g, ' ') // Crossref abstracts are JATS XML
    .replace(/\s+/g, ' ')
    .trim();

const decodeXml = (text: string) =>
  text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

interface CrossrefWork {
  title?: string[];
  author?: { given?: string; family?: string; name?: string }[];
  issued?: { 'date-parts'?: (number | null)[][] };
  'container-title'?: string[];
  abstract?: string;
  'is-referenced-by-count'?: number;
}

/** Crossref's `message` for one work, as PaperDetails. */
export function parseCrossref(work: CrossrefWork): PaperDetails | null {
  const title = clean(work.title?.[0] ?? '');
  if (!title) return null;
  return {
    title,
    authors: (work.author ?? [])
      .map((a) =>
        clean(a.name ?? [a.given, a.family].filter(Boolean).join(' ')),
      )
      .filter(Boolean),
    year: work.issued?.['date-parts']?.[0]?.[0] ?? null,
    venue: clean(work['container-title']?.[0] ?? '') || null,
    abstract: clean(work.abstract ?? ''),
    citationCount: work['is-referenced-by-count'] ?? null,
  };
}

/** arXiv's Atom answer for one id; null when it holds no entry. */
export function parseArxiv(atom: string): PaperDetails | null {
  const entry = /<entry>([\s\S]*?)<\/entry>/.exec(atom)?.[1];
  if (!entry) return null;
  // Strip tags first, then decode: "&lt;" in an abstract is text, not a tag
  const tag = (name: string, text = entry) =>
    decodeXml(
      clean(
        new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`).exec(text)?.[1] ??
          '',
      ),
    );
  const title = tag('title');
  // An unknown id comes back as an entry titled "Error"
  if (!title || title === 'Error') return null;
  const year = Number(tag('published').slice(0, 4));
  return {
    title,
    authors: [...entry.matchAll(/<author>([\s\S]*?)<\/author>/g)]
      .map((m) => tag('name', m[1]))
      .filter(Boolean),
    year: Number.isFinite(year) && year > 0 ? year : null,
    venue: tag('arxiv:journal_ref') || 'arXiv',
    abstract: tag('summary'),
    citationCount: null, // arXiv does not count citations
  };
}

/** Crossref for DOIs, arXiv for arXiv ids. No key needed for either. */
export class HttpPaperLookup implements PaperLookup {
  private readonly logger = new Logger(HttpPaperLookup.name);

  async lookup(id: PaperIdentifier): Promise<PaperDetails | null> {
    const url =
      id.kind === 'DOI'
        ? `${CROSSREF_URL}${encodeURIComponent(id.value)}`
        : `${ARXIV_URL}${encodeURIComponent(id.value)}`;
    const started = Date.now();
    const res = await fetch(url, {
      headers: { 'User-Agent': LOOKUP_USER_AGENT },
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
    });
    const body = await res.text();
    this.logger.log(
      `GET ${url} -> ${res.status}, ${body.length} bytes, ${Date.now() - started} ms`,
    );
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`${id.kind} lookup answered ${res.status}`);
    return id.kind === 'DOI'
      ? parseCrossref((JSON.parse(body) as { message: CrossrefWork }).message)
      : parseArxiv(body);
  }
}

/**
 * Used in tests and on a machine with NODE_ENV=test: no network. An id that
 * contains "not-found" does not exist; one that contains "unavailable" makes
 * the service fail.
 */
export class FakePaperLookup implements PaperLookup {
  lookup(id: PaperIdentifier): Promise<PaperDetails | null> {
    if (id.value.includes('unavailable')) {
      return Promise.reject(new Error('lookup service unavailable (fake)'));
    }
    if (id.value.includes('not-found')) return Promise.resolve(null);
    return Promise.resolve({
      title: `Fake title for ${id.value}`,
      authors: ['Rana Haddad', 'Karim Saad'],
      year: 2024,
      venue: id.kind === 'ARXIV' ? 'arXiv' : 'Fake Journal',
      abstract: 'A fake abstract.',
      citationCount: id.kind === 'DOI' ? 12 : null,
    });
  }
}
