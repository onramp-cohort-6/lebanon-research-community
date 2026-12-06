'use client';

import useSWR, { useSWRConfig } from 'swr';
import { useCallback } from 'react';
import type {
  AchievementCreateRequest,
  AchievementListResponse,
  AchievementResponse,
  AchievementReviewRequest,
  VerificationQueueRequest,
  VerificationQueueResponse,
} from '@repo/contracts';
import { apiPatch, apiPost, type ApiError } from '@/lib/api';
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

  return { achievements: data?.achievements, error, isLoading, create };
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
