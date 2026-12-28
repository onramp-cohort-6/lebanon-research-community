'use client';

import useSWR, { useSWRConfig } from 'swr';
import { toast } from 'sonner';
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  LibrarySearchRequest,
  LibrarySearchResponse,
  LibrarySearchResult,
  PaperAddRequest,
  PaperReaderResponse,
  WorkspacePaperListResponse,
  WorkspacePaperResponse,
} from '@repo/contracts';
import { ApiError, apiPost, apiPut } from '@/lib/api';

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
      // SWR stops polling after an error: without a retry, one failed refresh
      // would leave the progress on screen stuck. Too many requests passes too.
      shouldRetryOnError: (e: ApiError) =>
        e.status === 429 || !(e.status < 500),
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

/** Searches a library on demand, since a search may be an AI call (task-105). */
export function useLibrarySearch(workspaceId: string) {
  const [results, setResults] = useState<LibrarySearchResult[] | null>(null);
  const [isSearching, setSearching] = useState(false);
  // Going back to the library drops a search still running: its late answer
  // must not bring the results back
  const latest = useRef(0);
  const search = useCallback(
    async (query: string) => {
      const run = ++latest.current;
      setSearching(true);
      try {
        const found = await apiPost<LibrarySearchResponse>(
          `/workspaces/${workspaceId}/papers/search`,
          { query } satisfies LibrarySearchRequest,
        );
        if (run === latest.current) setResults(found.results);
      } catch (error) {
        if (run === latest.current) {
          // The results of an earlier search must not pass for this one's
          setResults(null);
          throw error;
        }
      } finally {
        if (run === latest.current) setSearching(false);
      }
    },
    [workspaceId],
  );
  const clear = useCallback(() => {
    latest.current++;
    setResults(null);
    setSearching(false);
  }, []);
  return { results, isSearching, search, clear };
}

/** The papers the caller opened last, across their clubs (task-18). */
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

/**
 * Records that the caller opened a paper, once its text has loaded, for
 * "Continue reading" on the home page (task-18). `paperId` is undefined until
 * then. A failure changes nothing on this page, so it is not shown.
 */
export function useRecordRead(
  workspaceId: string | undefined,
  paperId: string | undefined,
) {
  useEffect(() => {
    if (!workspaceId || !paperId) return;
    apiPut<void>(`/workspaces/${workspaceId}/papers/${paperId}/read`).catch(
      (e: unknown) => console.error('The opened paper was not recorded', e),
    );
  }, [workspaceId, paperId]);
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
