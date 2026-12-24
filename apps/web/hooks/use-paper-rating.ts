'use client';

import useSWR from 'swr';
import { toast } from 'sonner';
import { useCallback, useRef } from 'react';
import type {
  PaperRatingResponse,
  PaperRatingSetRequest,
} from '@repo/contracts';
import { ApiError, apiDelete, apiPut, fetcher } from '@/lib/api';

/** The rating as it will be once the save lands; the server's answer replaces it. */
function withMine(
  rating: PaperRatingResponse,
  mine: number | null,
): PaperRatingResponse {
  const count =
    rating.count - (rating.mine === null ? 0 : 1) + (mine === null ? 0 : 1);
  const sum =
    (rating.average ?? 0) * rating.count - (rating.mine ?? 0) + (mine ?? 0);
  return {
    average: count ? Math.round((sum / count) * 10) / 10 : null,
    count,
    mine,
  };
}

/** The club's rating of one paper, and the caller's own stars. */
export function usePaperRating(workspaceId: string, paperId: string) {
  const key = `/workspaces/${workspaceId}/papers/${paperId}/rating`;
  const { data, error, mutate } = useSWR<PaperRatingResponse, ApiError>(key);
  // Each click is sent after the one before, so the last click wins on the server
  const saves = useRef<Promise<unknown>>(Promise.resolve());

  /** Saves the caller's stars; null removes their rating. */
  const rate = useCallback(
    async (stars: number | null) => {
      if (!data) return;
      const turn = saves.current.then(async () => {
        if (stars !== null) {
          const body: PaperRatingSetRequest = { stars };
          return apiPut<PaperRatingResponse>(key, body);
        }
        await apiDelete<void>(key);
        return fetcher<PaperRatingResponse>(key);
      });
      // A failed save must not block the ones after it
      saves.current = turn.catch(() => undefined);
      try {
        await mutate(turn, {
          optimisticData: (current) => withMine(current ?? data, stars),
          rollbackOnError: true,
        });
      } catch (e) {
        toast.error(
          e instanceof ApiError ? e.message : 'Your rating was not saved.',
        );
      }
    },
    [data, key, mutate],
  );

  return { rating: data, error, rate };
}
