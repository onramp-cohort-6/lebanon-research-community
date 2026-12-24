'use client';

import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Search, X } from 'lucide-react';
import {
  useLibrarySearch,
  type LibrarySearchMode,
  type LibrarySearchResult,
} from '@/hooks/use-papers';
import { ApiError } from '@/lib/api';
import { authorLine } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { StatePanel } from '@/components/state-panel';

const MODES: Record<
  LibrarySearchMode,
  {
    label: string;
    inputLabel: string;
    placeholder: string;
    minLength: number; // the limits of the request schemas in @repo/contracts
    maxLength: number;
    found: string;
    nothing: string;
    advice: string;
  }
> = {
  WORDS: {
    label: 'Words',
    inputLabel: 'Search this library by words',
    placeholder: 'Words from a title, an author or the text',
    minLength: 2,
    maxLength: 200,
    found: 'Best matches first',
    nothing: 'No paper has these words',
    advice:
      'Every word must appear. Try fewer words, or search by meaning. The text of a paper still being indexed cannot be found yet.',
  },
  MEANING: {
    label: 'Meaning',
    inputLabel: 'Search this library by meaning',
    placeholder: 'Describe what you are looking for, in your own words',
    minLength: 3,
    maxLength: 300,
    found: 'Closest passages first',
    nothing: 'Nothing close in this library',
    advice:
      'Try other words, or a fuller question. Papers still being indexed cannot be found yet.',
  },
};
const MODE_KEYS = Object.keys(MODES) as LibrarySearchMode[];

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
 * Finds the club's papers by the words in them (task-24) or by meaning
 * (task-21). While results show, they take the place of the library
 * (`children`).
 */
export function LibrarySearch({
  workspaceId,
  children,
}: {
  workspaceId: string;
  children: React.ReactNode;
}) {
  const [mode, setMode] = useState<LibrarySearchMode>('WORDS');
  const [query, setQuery] = useState('');
  const { results, isSearching, search, clear } = useLibrarySearch(workspaceId);
  const text = MODES[mode];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await search(mode, query.trim());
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
      <div className="flex flex-col gap-2 sm:flex-row">
        <div
          role="radiogroup"
          aria-label="Search by"
          className="flex shrink-0 self-start rounded-xl border border-border bg-card p-1"
        >
          {MODE_KEYS.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => {
                if (m === mode) return;
                setMode(m);
                clear(); // the other search's results; the words stay
              }}
              className={cn(
                'rounded-lg px-3 py-1 text-sm leading-[22px] transition-colors',
                mode === m
                  ? 'bg-cedar-700 text-white'
                  : 'text-gray-600 hover:bg-gray-100',
              )}
            >
              {MODES[m].label}
            </button>
          ))}
        </div>
        <form onSubmit={submit} className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <label htmlFor="library-search" className="sr-only">
            {text.inputLabel}
          </label>
          <input
            id="library-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            required
            minLength={text.minLength}
            maxLength={text.maxLength}
            placeholder={text.placeholder}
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
      </div>

      {results ? (
        <section aria-label="Search results" className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <p role="status" className="text-sm text-gray-600">
              {results.length ? text.found : text.nothing}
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
            <StatePanel kind="no-results" title={text.nothing}>
              {text.advice}
            </StatePanel>
          )}
        </section>
      ) : (
        children
      )}
    </div>
  );
}
