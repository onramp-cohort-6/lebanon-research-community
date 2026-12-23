'use client';

import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Search, X } from 'lucide-react';
import type { LibrarySearchResponse } from '@repo/contracts';
import { useLibrarySearch } from '@/hooks/use-papers';
import { ApiError } from '@/lib/api';
import { authorLine } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { StatePanel } from '@/components/state-panel';

type Result = LibrarySearchResponse['results'][number];

/** A paper and the passage that matched; it opens the reader at the passage. */
function SearchResult({ result: { paper, passage } }: { result: Result }) {
  return (
    <li className="group relative space-y-1 px-4 py-3 transition-colors hover:bg-muted/60 sm:px-5">
      <Link
        href={`/w/${paper.workspace.slug}/papers/${paper.id}?p=${encodeURIComponent(passage.paragraphId)}`}
        className="font-display text-base leading-snug font-semibold text-ink after:absolute after:inset-0 group-hover:text-cedar-800"
      >
        {paper.title}
      </Link>
      <p className="text-sm text-gray-600">{authorLine(paper.authors)}</p>
      <blockquote className="border-l-2 border-cedar-700/40 pl-3 text-sm leading-relaxed text-gray-700">
        {passage.sectionHeading && (
          <span className="block text-xs text-gray-500">
            {passage.sectionHeading}
          </span>
        )}
        <span className="line-clamp-4">{passage.text}</span>
      </blockquote>
    </li>
  );
}

/**
 * Finds passages of the club's papers by meaning (task-21). While results
 * show, they take the place of the library (`children`).
 */
export function LibrarySearch({
  workspaceId,
  children,
}: {
  workspaceId: string;
  children: React.ReactNode;
}) {
  const [query, setQuery] = useState('');
  const { results, isSearching, search, clear } = useLibrarySearch(workspaceId);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await search(query);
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
      <form onSubmit={submit} className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <label htmlFor="library-search" className="sr-only">
          Search this library by meaning
        </label>
        <input
          id="library-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          required
          minLength={3}
          maxLength={300}
          placeholder="Describe what you are looking for, in your own words"
          className="h-10 w-full rounded-xl border border-border bg-card pr-28 pl-11 text-[15px] outline-none focus:border-cedar-500 focus:ring-4 focus:ring-cedar-500/15"
        />
        <Button
          type="submit"
          size="sm"
          disabled={isSearching}
          className="absolute top-1/2 right-1.5 -translate-y-1/2"
        >
          {isSearching && <Loader2 className="animate-spin" />}
          Search
        </Button>
      </form>

      {results ? (
        <section aria-label="Search results" className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <p role="status" className="text-sm text-gray-600">
              {results.length
                ? 'Closest passages first'
                : 'No passage is close to that'}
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
            <StatePanel kind="no-results" title="Nothing close in this library">
              Try other words, or a fuller question. Papers still being indexed
              cannot be found yet.
            </StatePanel>
          )}
        </section>
      ) : (
        children
      )}
    </div>
  );
}
