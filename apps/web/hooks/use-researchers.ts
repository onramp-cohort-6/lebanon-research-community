'use client';

import useSWR from 'swr';
import useSWRInfinite from 'swr/infinite';
import type {
  ResearcherListRequest,
  ResearcherListResponse,
  ResearcherProfileResponse,
} from '@repo/contracts';
import type { ApiError } from '@/lib/api';
import { toQuery } from '@/lib/query';

/**
 * The directory, 20 researchers a page, growing with "Show more": each page
 * asks for the people after the last one it has. Pass `enabled: false` to
 * wait (the search page before anything is typed).
 */
export function useResearchers(
  filters: Omit<ResearcherListRequest, 'cursor'>,
  enabled = true,
) {
  const path = enabled ? `/researchers${toQuery(filters)}` : null;
  const { data, error, isLoading, isValidating, size, setSize, mutate } =
    useSWRInfinite<ResearcherListResponse, ApiError>(
      (index, previous: ResearcherListResponse | null) => {
        if (!path) return null;
        if (index === 0) return path;
        if (!previous?.nextCursor) return null;
        const join = path.includes('?') ? '&' : '?';
        return `${path}${join}cursor=${previous.nextCursor}`;
      },
      { keepPreviousData: true },
    );
  return {
    researchers: data?.flatMap((page) => page.researchers),
    total: data?.[0]?.total,
    hasMore: !!data?.at(-1)?.nextCursor,
    loadingMore: isValidating && size > (data?.length ?? 0),
    showMore: () => void setSize(size + 1),
    retry: () => void mutate(),
    error,
    isLoading,
  };
}

export function useResearcher(id: string) {
  const { data, error, isLoading } = useSWR<
    ResearcherProfileResponse,
    ApiError
  >(`/researchers/${id}`);
  return { researcher: data, error, isLoading };
}
