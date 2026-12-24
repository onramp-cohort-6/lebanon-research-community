'use client';

import useSWR, { useSWRConfig } from 'swr';
import { useCallback } from 'react';
import type {
  AchievementCreateRequest,
  AchievementListResponse,
  AchievementResponse,
  AchievementReviewRequest,
  AchievementUpdateRequest,
  VerificationQueueRequest,
  VerificationQueueResponse,
} from '@repo/contracts';
import { apiDelete, apiPatch, apiPost, type ApiError } from '@/lib/api';
import { toQuery } from '@/lib/query';

export function useMyAchievements() {
  const { data, error, isLoading, mutate } = useSWR<
    AchievementListResponse,
    ApiError
  >('/achievements/mine');

  const create = useCallback(
    async (body: AchievementCreateRequest) => {
      const created = await apiPost<AchievementResponse>('/achievements', body);
      await mutate();
      return created;
    },
    [mutate],
  );

  // An edit of an entry already asked sends it back to PENDING (the API decides)
  const update = useCallback(
    async (id: string, body: AchievementUpdateRequest) => {
      const updated = await apiPatch<AchievementResponse>(
        `/achievements/${id}`,
        body,
      );
      await mutate();
      return updated;
    },
    [mutate],
  );

  const ask = useCallback(
    async (id: string) => {
      const asked = await apiPost<AchievementResponse>(
        `/achievements/${id}/request-verification`,
      );
      await mutate();
      return asked;
    },
    [mutate],
  );

  const withdraw = useCallback(
    async (id: string) => {
      const back = await apiPost<AchievementResponse>(
        `/achievements/${id}/withdraw`,
      );
      await mutate();
      return back;
    },
    [mutate],
  );

  const remove = useCallback(
    async (id: string) => {
      await apiDelete<void>(`/achievements/${id}`);
      await mutate();
    },
    [mutate],
  );

  return {
    achievements: data?.achievements,
    error,
    isLoading,
    create,
    update,
    ask,
    withdraw,
    remove,
  };
}

/** The newest verified achievements of the whole community (task-18). */
export function useRecentAchievements() {
  const { data, error, isLoading } = useSWR<AchievementListResponse, ApiError>(
    '/achievements/recent',
  );
  return { achievements: data?.achievements, error, isLoading };
}

/**
 * The institution admin's queue. The API answers 403 to anyone who administers
 * no institution, which is how the UI decides whether to show the page at all.
 */
export function useVerificationQueue(params: VerificationQueueRequest = {}) {
  const { data, error, isLoading, mutate } = useSWR<
    VerificationQueueResponse,
    ApiError
  >(`/achievements/verification-queue${toQuery(params)}`, {
    keepPreviousData: true,
    shouldRetryOnError: false,
  });
  const { mutate: mutateAll } = useSWRConfig();

  const review = useCallback(
    async (id: string, body: AchievementReviewRequest) => {
      const updated = await apiPatch<AchievementResponse>(
        `/achievements/${id}/review`,
        body,
      );
      // Every tab and the pending badge in the account menu change together
      await mutateAll(
        (key) =>
          typeof key === 'string' &&
          key.startsWith('/achievements/verification-queue'),
      );
      return updated;
    },
    [mutateAll],
  );

  return {
    items: data?.items,
    counts: data?.counts,
    institutions: data?.institutions,
    isOrgAdmin: data !== undefined,
    forbidden: error?.status === 403,
    error: error?.status === 403 ? undefined : error,
    isLoading,
    refresh: mutate,
    review,
  };
}
