'use client';

import useSWR from 'swr';
import type {
  ResearcherListRequest,
  ResearcherListResponse,
  ResearcherProfileResponse,
} from '@repo/contracts';
import type { ApiError } from '@/lib/api';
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
  const { data, error, isLoading } = useSWR<
    ResearcherProfileResponse,
    ApiError
  >(`/researchers/${id}`);
  return { researcher: data, error, isLoading };
}
