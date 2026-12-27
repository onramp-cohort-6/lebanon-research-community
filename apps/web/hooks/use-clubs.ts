'use client';

import useSWR, { mutate as globalMutate } from 'swr';
import { useCallback } from 'react';
import type {
  ClubCreateBody,
  ClubDetailResponse,
  ClubListRequest,
  ClubListResponse,
  ClubRatingCreateRequest,
  ClubUpdateRequest,
  JoinRequestCreateRequest,
} from '@repo/contracts';
import { apiDelete, apiPatch, apiPost, apiPut, type ApiError } from '@/lib/api';
import { toQuery } from '@/lib/query';

/** Pass `enabled: false` to wait (the search page before anything is typed). */
export function useClubs(filters: ClubListRequest = {}, enabled = true) {
  const { data, error, isLoading } = useSWR<ClubListResponse, ApiError>(
    enabled ? `/clubs${toQuery(filters)}` : null,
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

/** Lists that show a club: the directory and the workspace switcher. */
const isClubList = (key: unknown) =>
  typeof key === 'string' &&
  (key.startsWith('/clubs?') || key === '/clubs' || key === '/workspaces/mine');

/** Create a club; its creator becomes ADMIN (task-6). */
export function useCreateClub() {
  return useCallback(async (body: ClubCreateBody) => {
    const created = await apiPost<ClubDetailResponse>('/clubs', body);
    await globalMutate(isClubList);
    return created;
  }, []);
}

export function useClub(slug: string) {
  const { data, error, isLoading, mutate } = useSWR<
    ClubDetailResponse,
    ApiError
  >(`/clubs/${slug}`);

  const refreshLists = useCallback(() => {
    void globalMutate(isClubList);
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

  const cancelJoin = useCallback(async () => {
    const updated = await apiDelete<ClubDetailResponse>(`/clubs/${slug}/join`);
    await mutate(updated, { revalidate: false });
    refreshLists();
    return updated;
  }, [slug, mutate, refreshLists]);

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

  /** An admin edits the settings; send only the ones that change (task-49). */
  const id = data?.id;
  const update = useCallback(
    async (body: ClubUpdateRequest) => {
      const updated = await apiPatch<ClubDetailResponse>(
        `/workspaces/${id}`,
        body,
      );
      await mutate(updated, { revalidate: false });
      refreshLists();
      return updated;
    },
    [id, mutate, refreshLists],
  );

  return { club: data, error, isLoading, join, cancelJoin, rate, update };
}
