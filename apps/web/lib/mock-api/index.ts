/**
 * In-browser stand-in for the public paper catalog, the only endpoints the API
 * does not have yet. Enabled with NEXT_PUBLIC_API_MOCKS=true; task-50 builds
 * the real ones and deletes this folder.
 */
import type {
  PaperCardResponse,
  PaperDetailResponse,
  PaperFeedResponse,
} from '@repo/contracts';
import { ApiError } from '../api';
import { catalogPapers } from './papers';

export const NOT_MOCKED = Symbol('not-mocked');

function toCard(p: (typeof catalogPapers)[number]): PaperCardResponse {
  // Copy only card fields; the abstract is detail-only
  const card = { ...p } as Partial<typeof p>;
  delete card.abstract;
  return {
    ...(card as Omit<typeof p, 'abstract'>),
    viewerCollectionIds: [],
    workspaceCopies: [],
  };
}

function list(query: URLSearchParams): PaperFeedResponse {
  const q = query.get('q')?.toLowerCase().trim();
  const topic = query.get('topic');
  const cited = query.get('sort') === 'cited';
  const papers = catalogPapers
    .filter(
      (p) =>
        (!topic || p.topic === topic) &&
        (!q ||
          [
            p.title,
            p.takeaway,
            ...p.institutions,
            ...p.authors.map((a) => a.name),
            ...p.subtopics,
          ].some((s) => s.toLowerCase().includes(q))),
    )
    .map(toCard)
    .sort((a, b) =>
      cited
        ? (b.citationCount ?? 0) - (a.citationCount ?? 0)
        : String(b.publishedAt).localeCompare(String(a.publishedAt)),
    );
  return { papers, nextCursor: null };
}

function detail(id: string): PaperDetailResponse {
  const p = catalogPapers.find((x) => x.id === id);
  if (!p) throw new ApiError(404, 'Paper not found.');
  const similar = catalogPapers
    .filter(
      (x) =>
        x.id !== p.id &&
        (x.topic === p.topic ||
          x.subtopics.some((s) => p.subtopics.includes(s))),
    )
    .slice(0, 3)
    .map(toCard);
  return { ...toCard(p), abstract: p.abstract, doi: null, similar };
}

export function mockRequest(method: string, endpoint: string): unknown {
  if (method !== 'GET') return NOT_MOCKED;
  const url = new URL(endpoint, 'http://mock.local');
  if (url.pathname === '/papers') return list(url.searchParams);
  const id = /^\/papers\/([^/]+)$/.exec(url.pathname)?.[1];
  return id ? detail(id) : NOT_MOCKED;
}
