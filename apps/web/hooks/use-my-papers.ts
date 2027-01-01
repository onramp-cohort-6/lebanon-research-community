'use client';

import { useCallback, useEffect, useRef } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import useSWRInfinite from 'swr/infinite';
import type {
  PaperSubmissionListResponse,
  PaperSubmissionResponse,
  ResearcherPaperListResponse,
} from '@repo/contracts';
import { apiDelete, apiPost, type ApiError } from '@/lib/api';
import { toQuery } from '@/lib/query';

const CHECK_EVERY_MS = 2_000;

/** The papers on a researcher's profile, last added first. */
export function useResearcherPapers(id: string) {
  const { data, error, isLoading, isValidating, size, setSize, mutate } =
    useSWRInfinite<ResearcherPaperListResponse, ApiError>(
      (index, previous: ResearcherPaperListResponse | null) => {
        if (index > 0 && !previous?.nextCursor) return null;
        const cursor = previous?.nextCursor ?? undefined;
        return `/researchers/${id}/papers${toQuery({ cursor })}`;
      },
    );

  const remove = useCallback(
    async (paperId: string) => {
      await apiDelete<void>(`/papers/${paperId}/authorship`);
      await mutate();
    },
    [mutate],
  );

  return {
    papers: data?.flatMap((page) => page.papers),
    total: data?.[0]?.total,
    error,
    isLoading,
    hasMore: !!data?.at(-1)?.nextCursor,
    loadingMore: isValidating && size > (data?.length ?? 0),
    showMore: () => void setSize(size + 1),
    refresh: mutate,
    remove,
  };
}

/** "This is my paper": sends it to be checked in the background. */
export function useAddMyPaper() {
  const { mutate } = useSWRConfig();
  return useCallback(
    async (identifier: string) => {
      const sent = await apiPost<PaperSubmissionResponse>(
        '/paper-submissions',
        { identifier },
      );
      // Shown as being checked at once: when the next answer no longer has it,
      // the profile knows to reload, however fast the check was
      await mutate<PaperSubmissionListResponse>(
        '/paper-submissions/mine',
        (current) => ({
          submissions: [
            sent,
            ...(current?.submissions.filter((s) => s.id !== sent.id) ?? []),
          ],
        }),
      );
      return sent;
    },
    [mutate],
  );
}

/**
 * The caller's papers that are not on their profile yet. While one is being
 * checked it asks again every 2 seconds, and `onChecked` runs when one is done.
 */
export function useMySubmissions(enabled: boolean, onChecked: () => void) {
  const { data, error, mutate } = useSWR<PaperSubmissionListResponse, ApiError>(
    enabled ? '/paper-submissions/mine' : null,
    {
      refreshInterval: (latest) =>
        latest?.submissions.some((s) => s.status === 'CHECKING')
          ? CHECK_EVERY_MS
          : 0,
    },
  );
  const checking = data?.submissions.filter(
    (s) => s.status === 'CHECKING',
  ).length;
  const before = useRef(checking);
  useEffect(() => {
    if ((checking ?? 0) < (before.current ?? 0)) onChecked();
    before.current = checking;
  }, [checking, onChecked]);

  const remove = useCallback(
    async (id: string) => {
      await apiDelete<void>(`/paper-submissions/${id}`);
      await mutate();
    },
    [mutate],
  );

  return {
    submissions: data?.submissions,
    error,
    retry: () => void mutate(),
    remove,
  };
}
