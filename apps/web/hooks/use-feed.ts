'use client';

import useSWR from 'swr';
import useSWRInfinite from 'swr/infinite';
import { useCallback } from 'react';
import type {
  PaperFeedRequest,
  PaperFeedResponse,
  TopicListResponse,
} from '@repo/contracts';
import type { ApiError } from '@/lib/api';
import { toQuery } from '@/lib/query';

/**
 * The public catalog, 20 papers a page, growing with "Show more": the papers
 * browser and the search page. Pass `enabled: false` to wait (the search page
 * before anything is typed).
 */
export function usePaperSearch(
  filters: Omit<PaperFeedRequest, 'cursor'>,
  enabled = true,
) {
  const { data, error, isLoading, isValidating, size, setSize, mutate } =
    useSWRInfinite<PaperFeedResponse, ApiError>(
      (index, previous: PaperFeedResponse | null) => {
        if (!enabled) return null;
        if (index === 0) return `/papers${toQuery(filters)}`;
        if (!previous?.nextCursor) return null;
        return `/papers${toQuery({ ...filters, cursor: previous.nextCursor })}`;
      },
      // Coming back to the list reloads every page, not only the first: a
      // paper saved meanwhile must not show as unsaved
      { revalidateAll: true },
    );
  return {
    papers: data?.flatMap((page) => page.papers),
    hasMore: !!data?.at(-1)?.nextCursor,
    loadingMore: isValidating && size > (data?.length ?? 0),
    showMore: () => void setSize(size + 1),
    retry: () => void mutate(),
    error,
    isLoading,
  };
}

export function useTopics() {
  const { data, error } = useSWR<TopicListResponse, ApiError>('/topics', {
    revalidateIfStale: false,
  });
  return { topics: data?.topics, error };
}

/** A topic's name from its slug; "Research" while unknown. */
export function useTopicName() {
  const { topics } = useTopics();
  return useCallback(
    (slug: string) => topics?.find((t) => t.slug === slug)?.name ?? 'Research',
    [topics],
  );
}
