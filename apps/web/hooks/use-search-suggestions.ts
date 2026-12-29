'use client';

import { useEffect, useState } from 'react';
import useSWR from 'swr';
import type { SearchSuggestResponse } from '@repo/contracts';
import type { ApiError } from '@/lib/api';
import { toQuery } from '@/lib/query';

const WAIT_MS = 200; // typing pauses this long before a request
const MIN_LENGTH = 2;

/**
 * The few best matches of each kind while someone types (task-111). The last
 * ones stay on screen until the next arrive; `isCurrent` is false meanwhile. An
 * error shows nothing: Enter still opens the search page, which reports it.
 */
export function useSearchSuggestions(text: string) {
  const q = text.trim().slice(0, 100);
  const [settled, setSettled] = useState(q);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(q), WAIT_MS);
    return () => clearTimeout(timer);
  }, [q]);

  const enabled = q.length >= MIN_LENGTH && settled.length >= MIN_LENGTH;
  const { data, error, isLoading } = useSWR<SearchSuggestResponse, ApiError>(
    enabled ? `/search/suggest${toQuery({ q: settled })}` : null,
    { keepPreviousData: true, revalidateOnFocus: false },
  );
  return {
    found: enabled && !error ? data : undefined,
    isCurrent: enabled && settled === q && !isLoading,
  };
}
