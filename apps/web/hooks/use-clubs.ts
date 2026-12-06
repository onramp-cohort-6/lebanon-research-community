'use client';

import useSWR, { mutate as globalMutate } from 'swr';
import { useCallback } from 'react';
import type {
  ClubDetailResponse,
  ClubListRequest,
  ClubListResponse,
  ClubRatingCreateRequest,
  JoinRequestCreateRequest,
} from '@repo/contracts';
import { apiPost, apiPut, type ApiError } from '@/lib/api';
import { toQuery } from '@/lib/query';

export function useClubs(filters: ClubListRequest = {}) {
  const { data, error, isLoading } = useSWR<ClubListResponse, ApiError>(
    `/clubs${toQuery(filters)}`,
    { keepPreviousData: true },
  );
  return {
    clubs: data?.clubs,
    total: data?.total,
    platformAverage: data?.platformAverage,
    error,
    isLoading,
  };
}

export function useClub(slug: string) {
  const { data, error, isLoading, mutate } = useSWR<
    ClubDetailResponse,
    ApiError
  >(`/clubs/${slug}`);

  const refreshLists = useCallback(() => {
    void globalMutate(
      (key) =>
        typeof key === 'string' &&
        (key.startsWith('/clubs?') ||
          key === '/clubs' ||
          key === '/workspaces/mine'),
    );
  }, []);

  const join = useCallback(
    async (body: JoinRequestCreateRequest = {}) => {
      const updated = await apiPost<ClubDetailResponse>(
        `/clubs/${slug}/join`,
        body,
      );
      await mutate(updated, { revalidate: false });
      refreshLists();
      return updated;
    },
    [slug, mutate, refreshLists],
  );

  const rate = useCallback(
    async (body: ClubRatingCreateRequest) => {
      const updated = await apiPut<ClubDetailResponse>(
        `/clubs/${slug}/rating`,
        body,
      );
      await mutate(updated, { revalidate: false });
      refreshLists();
      return updated;
    },
    [slug, mutate, refreshLists],
  );

  return { club: data, error, isLoading, join, rate };
}
