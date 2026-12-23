'use client';

import useSWR, { useSWRConfig } from 'swr';
import { toast } from 'sonner';
import { useCallback, useRef, useState } from 'react';
import type {
  LibrarySearchRequest,
  LibrarySearchResponse,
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

/** Search by meaning. Runs on demand, since each search is an AI call. */
export function useLibrarySearch(workspaceId: string) {
  const [data, setData] = useState<LibrarySearchResponse | null>(null);
  const [isSearching, setSearching] = useState(false);
  // Going back to the library drops a search still running: its late answer
  // must not bring the results back
  const latest = useRef(0);
  const search = useCallback(
    async (query: string) => {
      const run = ++latest.current;
      setSearching(true);
      try {
        const response = await apiPost<LibrarySearchResponse>(
          `/workspaces/${workspaceId}/papers/semantic-search`,
          { query } satisfies LibrarySearchRequest,
        );
        if (run === latest.current) setData(response);
      } catch (error) {
        if (run === latest.current) throw error;
      } finally {
        if (run === latest.current) setSearching(false);
      }
    },
    [workspaceId],
  );
  const clear = useCallback(() => {
    latest.current++;
    setData(null);
    setSearching(false);
  }, []);
  return { results: data?.results, isSearching, search, clear };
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
