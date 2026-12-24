'use client';

import useSWR from 'swr';
import { useCallback, useState } from 'react';
import type {
  PaperFeedRequest,
  PaperFeedResponse,
  PaperSemanticSearchResponse,
  TopicListResponse,
} from '@repo/contracts';
import { apiPost, type ApiError } from '@/lib/api';
import { toQuery } from '@/lib/query';

/** Catalog listing: the papers browser and the composer's paper picker. */
export function usePaperSearch(params: PaperFeedRequest, enabled = true) {
  const { data, error, isLoading } = useSWR<PaperFeedResponse, ApiError>(
    enabled ? `/papers${toQuery(params)}` : null,
    { keepPreviousData: true },
  );
  return { papers: data?.papers, error, isLoading };
}

/** Plain-words search. Runs on demand, since each call costs an embedding. */
export function useSemanticSearch() {
  const [data, setData] = useState<PaperSemanticSearchResponse | null>(null);
  const [isSearching, setSearching] = useState(false);
  const search = useCallback(async (query: string) => {
    setSearching(true);
    try {
      const result = await apiPost<PaperSemanticSearchResponse>(
        '/papers/semantic-search',
        { query },
      );
      setData(result);
      return result;
    } finally {
      setSearching(false);
    }
  }, []);
  const clear = useCallback(() => setData(null), []);
  return { results: data?.results, isSearching, search, clear };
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
