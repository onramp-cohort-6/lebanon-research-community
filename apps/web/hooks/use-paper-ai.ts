'use client';

import useSWR from 'swr';
import { useCallback } from 'react';
import type {
  AiMode,
  AskPaperRequest,
  AskPaperResponse,
  PaperSummaryResponse,
} from '@repo/contracts';
import { apiPost, type ApiError } from '@/lib/api';

export function usePaperSummary(
  workspaceId: string | undefined,
  paperId: string,
  mode: AiMode | null,
) {
  const { data, error, isLoading } = useSWR<PaperSummaryResponse, ApiError>(
    workspaceId && mode
      ? `/workspaces/${workspaceId}/papers/${paperId}/ai/${mode}`
      : null,
  );
  return { summary: data, error, isLoading };
}

export function useAskPaper(workspaceId: string | undefined, paperId: string) {
  return useCallback(
    (body: AskPaperRequest) =>
      apiPost<AskPaperResponse>(
        `/workspaces/${workspaceId}/papers/${paperId}/ask`,
        body,
      ),
    [workspaceId, paperId],
  );
}
