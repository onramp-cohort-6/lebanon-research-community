'use client';

import useSWR, { useSWRConfig } from 'swr';
import { toast } from 'sonner';
import { useCallback } from 'react';
import type {
  PaperAddRequest,
  PaperReaderResponse,
  WorkspacePaperListResponse,
  WorkspacePaperResponse,
} from '@repo/contracts';
import { ApiError, apiPost } from '@/lib/api';

export function useWorkspacePapers(workspaceId: string | undefined) {
  const { data, error, isLoading, mutate } = useSWR<
    WorkspacePaperListResponse,
    ApiError
  >(
    workspaceId ? `/workspaces/${workspaceId}/papers` : null,
    // Poll while anything is still indexing or being looked up, so progress
    // moves on screen
    {
      refreshInterval: (latest) =>
        latest?.papers.some(
          (p) =>
            p.index.status === 'INDEXING' ||
            p.index.status === 'QUEUED' ||
            p.lookupStatus === 'PENDING',
        )
          ? 5000
          : 0,
    },
  );

  const addPaper = useCallback(
    async (body: PaperAddRequest) => {
      const paper = await apiPost<WorkspacePaperResponse>(
        `/workspaces/${workspaceId}/papers`,
        body,
      );
      await mutate();
      return paper;
    },
    [workspaceId, mutate],
  );

  return {
    papers: data?.papers,
    total: data?.total,
    error,
    isLoading,
    addPaper,
  };
}

export function useReadingList() {
  const { data, error, isLoading } = useSWR<
    WorkspacePaperListResponse,
    ApiError
  >('/me/reading');
  return { papers: data?.papers, error, isLoading };
}

export function usePaperText(workspaceId: string | undefined, paperId: string) {
  const { data, error, isLoading } = useSWR<PaperReaderResponse, ApiError>(
    workspaceId ? `/workspaces/${workspaceId}/papers/${paperId}/text` : null,
  );
  return { reader: data, error, isLoading };
}

/** Re-queues a paper whose indexing failed. */
export function useReindexPaper(
  workspaceId: string | undefined,
  paperId: string,
) {
  const { mutate } = useSWRConfig();
  return useCallback(async () => {
    try {
      await apiPost<WorkspacePaperResponse>(
        `/workspaces/${workspaceId}/papers/${paperId}/reindex`,
      );
      toast.success('Indexing queued again.');
      await mutate(
        (key) =>
          typeof key === 'string' &&
          key.startsWith(`/workspaces/${workspaceId}/papers`),
      );
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'Indexing could not be restarted.',
      );
    }
  }, [workspaceId, paperId, mutate]);
}
