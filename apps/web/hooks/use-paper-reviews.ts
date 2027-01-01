'use client';

import { useCallback } from 'react';
import { useSWRConfig } from 'swr';
import useSWRInfinite from 'swr/infinite';
import type {
  PaperReviewDecideRequest,
  PaperReviewListRequest,
  PaperReviewListResponse,
} from '@repo/contracts';
import { apiPost, type ApiError } from '@/lib/api';
import { toQuery } from '@/lib/query';

/** The platform admins' queue. Pass enabled: false for anyone else (it is a 403). */
export function usePaperReviews(
  status: PaperReviewListRequest['status'],
  { enabled }: { enabled: boolean },
) {
  const { data, error, isLoading, isValidating, size, setSize, mutate } =
    useSWRInfinite<PaperReviewListResponse, ApiError>(
      (index, previous: PaperReviewListResponse | null) => {
        if (!enabled || (index > 0 && !previous?.nextCursor)) return null;
        const cursor = previous?.nextCursor ?? undefined;
        return `/paper-reviews${toQuery({ status, cursor })}`;
      },
    );
  const { mutate: mutateAll } = useSWRConfig();

  const decide = useCallback(
    async (id: string, body: PaperReviewDecideRequest) => {
      await apiPost<void>(`/paper-reviews/${id}/decision`, body);
      await mutate();
      // An accepted paper shows on its author's profile
      await mutateAll(
        (key) => typeof key === 'string' && key.startsWith('/researchers/'),
      );
    },
    [mutate, mutateAll],
  );

  return {
    items: data?.flatMap((page) => page.items),
    openCount: data?.[0]?.openCount,
    error,
    isLoading,
    hasMore: !!data?.at(-1)?.nextCursor,
    loadingMore: isValidating && size > (data?.length ?? 0),
    showMore: () => setSize(size + 1),
    refresh: () => mutate(),
    decide,
  };
}
