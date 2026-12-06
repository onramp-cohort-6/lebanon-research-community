'use client';

import useSWR from 'swr';
import { useCallback } from 'react';
import type {
  AiMode,
  FeedDigestResponse,
  NotificationListResponse,
  PaperSummaryResponse,
  RecommendationListResponse,
} from '@repo/contracts';
import { apiPut, type ApiError } from '@/lib/api';

/** Cached AI summary of a public paper in one reading mode. */
export function usePublicPaperAi(paperId: string, mode: AiMode) {
  const { data, error, isLoading } = useSWR<PaperSummaryResponse, ApiError>(
    `/papers/${paperId}/ai/${mode}`,
    { revalidateIfStale: false },
  );
  return { summary: data, error, isLoading };
}

export function useDigest() {
  const { data, error, isLoading } = useSWR<FeedDigestResponse, ApiError>(
    '/me/digest',
    { revalidateIfStale: false },
  );
  return { digest: data, error, isLoading };
}

export function useRecommendations() {
  const { data } = useSWR<RecommendationListResponse, ApiError>(
    '/me/recommendations',
    { revalidateIfStale: false },
  );
  return { recommendations: data?.papers };
}

export function useNotifications() {
  const { data, mutate } = useSWR<NotificationListResponse, ApiError>(
    '/me/notifications',
    { refreshInterval: 60_000 },
  );
  const markAllRead = useCallback(async () => {
    await apiPut('/me/notifications/read');
    await mutate();
  }, [mutate]);
  return {
    notifications: data?.notifications,
    unreadCount: data?.unreadCount ?? 0,
    markAllRead,
  };
}
