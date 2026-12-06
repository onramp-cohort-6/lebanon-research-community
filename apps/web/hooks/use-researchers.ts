'use client';

import useSWR from 'swr';
import { useCallback } from 'react';
import type {
  ResearcherListRequest,
  ResearcherListResponse,
  ResearcherProfileResponse,
} from '@repo/contracts';
import { apiPost, type ApiError } from '@/lib/api';
import { toQuery } from '@/lib/query';

export function useResearchers(filters: ResearcherListRequest) {
  const { data, error, isLoading } = useSWR<ResearcherListResponse, ApiError>(
    `/researchers${toQuery(filters)}`,
    { keepPreviousData: true },
  );
  return {
    researchers: data?.researchers,
    total: data?.total,
    error,
    isLoading,
  };
}

export function useResearcher(id: string) {
  const { data, error, isLoading, mutate } = useSWR<
    ResearcherProfileResponse,
    ApiError
  >(`/researchers/${id}`);

  // Sends a request, or accepts the one they sent
  const connect = useCallback(async () => {
    const updated = await apiPost<ResearcherProfileResponse>(
      `/researchers/${id}/connection`,
    );
    await mutate(updated, { revalidate: false });
    return updated;
  }, [id, mutate]);

  return { researcher: data, error, isLoading, connect };
}
