'use client';

import useSWR from 'swr';
import { useCallback } from 'react';
import type {
  PaperFeedRequest,
  PaperFeedResponse,
  TopicListResponse,
} from '@repo/contracts';
import type { ApiError } from '@/lib/api';
import { toQuery } from '@/lib/query';

/** Catalog listing: the papers browser and the search page. */
export function usePaperSearch(params: PaperFeedRequest, enabled = true) {
  const { data, error, isLoading } = useSWR<PaperFeedResponse, ApiError>(
    enabled ? `/papers${toQuery(params)}` : null,
    { keepPreviousData: true },
  );
  return { papers: data?.papers, error, isLoading };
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
