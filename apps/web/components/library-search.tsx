'use client';

import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { X } from 'lucide-react';
import type { LibrarySearchResult } from '@repo/contracts';
import { useLibrarySearch } from '@/hooks/use-papers';
import { ApiError } from '@/lib/api';
import { authorLine } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { SearchFilterBar } from '@/components/search-filter-bar';
import { StatePanel } from '@/components/state-panel';

// The limits of librarySearchRequestSchema
const MIN_LENGTH = 2;
const MAX_LENGTH = 300;
const NOTHING_FOUND = 'Nothing found in this library';

/** A paper and the passage that matched; it opens the reader at the passage. */
function SearchResult({
  result: { paper, snippet },
}: {
  result: LibrarySearchResult;
}) {
  const place = snippet?.paragraphId
    ? `?p=${encodeURIComponent(snippet.paragraphId)}`
    : '';
  return (
    <li className="group relative space-y-1 px-4 py-3 transition-colors hover:bg-muted/60 sm:px-5">
      <Link
        href={`/w/${paper.workspace.slug}/papers/${paper.id}${place}`}
        className="font-display text-base leading-snug font-semibold text-ink after:absolute after:inset-0 group-hover:text-cedar-800"
      >
        {paper.title}
      </Link>
      <p className="text-sm text-gray-600">{authorLine(paper.authors)}</p>
      {snippet && (
        <blockquote className="border-l-2 border-cedar-700/40 pl-3 text-sm leading-relaxed text-gray-700">
          {snippet.sectionHeading && (
            <span className="block text-xs text-gray-500">
              {snippet.sectionHeading}
            </span>
          )}
          <span className="line-clamp-4">
            {/* The pieces have no id and never change order */}
            {snippet.parts.map((part, i) =>
              part.isMatch ? (
                <mark
                  key={i}
                  className="rounded-sm bg-cedar-100 px-0.5 font-medium text-foreground"
                >
                  {part.text}
                </mark>
              ) : (
                <span key={i}>{part.text}</span>
              ),
            )}
          </span>
        </blockquote>
      )}
    </li>
  );
}

/**
 * Finds the club's papers. The API decides how to search (task-105), so there
 * is nothing to choose here. While results show, they take the place of the
 * library (`children`), and the filters go: they apply to the library, not to
 * a search.
 */
export function LibrarySearch({
  workspaceId,
  filters,
  activeFilters,
  onClearFilters,
  children,
}: {
  workspaceId: string;
  /** Filter controls for the library list. */
  filters?: React.ReactNode;
  activeFilters?: number;
  onClearFilters?: () => void;
  children: React.ReactNode;
}) {
  const [query, setQuery] = useState('');
  const { results, isSearching, search, clear } = useLibrarySearch(workspaceId);

  const submit = async () => {
    const words = query.trim();
    // The input's own minLength counts spaces, the API does not
    if (words.length < MIN_LENGTH) {
      toast.error(`Type at least ${MIN_LENGTH} characters.`);
      return;
    }
    try {
      await search(words);
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : 'The search did not run. Try again.',
      );
    }
  };

  return (
    <div className="space-y-4">
      <SearchFilterBar
        id="library-search"
        label="Search this library"
        placeholder="A title, an author, a topic or a question"
        value={query}
        onChange={setQuery}
        onSubmit={submit}
        isSearching={isSearching}
        required
        minLength={MIN_LENGTH}
        maxLength={MAX_LENGTH}
        activeFilters={activeFilters}
        onClearFilters={onClearFilters}
      >
        {!results && filters}
      </SearchFilterBar>

      {results ? (
        <section aria-label="Search results" className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <p role="status" className="text-sm text-gray-600">
              {results.length ? 'Best matches first' : NOTHING_FOUND}
            </p>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                clear();
                setQuery('');
              }}
            >
              <X /> Back to the library
            </Button>
          </div>
          {results.length ? (
            <ul className="divide-y divide-gray-200 overflow-hidden rounded-3xl border border-border bg-card">
              {results.map((r) => (
                <SearchResult key={r.paper.id} result={r} />
              ))}
            </ul>
          ) : (
            <StatePanel kind="no-results" title={NOTHING_FOUND}>
              Try other words, or a fuller question. The text of a paper still
              being indexed cannot be found yet.
            </StatePanel>
          )}
        </section>
      ) : (
        children
      )}
    </div>
  );
}
