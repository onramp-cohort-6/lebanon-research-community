'use client';

import useSWR from 'swr';
import { useCallback, useState } from 'react';
import type {
  AchievementExtractRequest,
  AchievementExtractResponse,
  AiUsageResponse,
  CollaboratorSuggestionListResponse,
  KeyTermListResponse,
  LibraryAskRequest,
  LibraryAskResponse,
  PostAssistRequest,
  PostAssistResponse,
  PostTagSuggestionRequest,
  PostTagSuggestionResponse,
  SessionPrepResponse,
} from '@repo/contracts';
import { apiPost, type ApiError } from '@/lib/api';

/** Wraps a one-off AI POST with its loading state. */
function useAction<Req, Res>(endpoint: string | null) {
  const [isRunning, setRunning] = useState(false);
  const run = useCallback(
    async (body?: Req) => {
      if (!endpoint) throw new Error('No endpoint');
      setRunning(true);
      try {
        return await apiPost<Res>(endpoint, body);
      } finally {
        setRunning(false);
      }
    },
    [endpoint],
  );
  return { run, isRunning };
}

export const usePostAssist = () =>
  useAction<PostAssistRequest, PostAssistResponse>('/ai/post-assist');

export const suggestPostTags = (body: PostTagSuggestionRequest) =>
  apiPost<PostTagSuggestionResponse>('/ai/post-tags', body);

export const useAchievementExtract = () =>
  useAction<AchievementExtractRequest, AchievementExtractResponse>(
    '/me/achievements/extract',
  );

export const useLibraryAsk = (workspaceId: string) =>
  useAction<LibraryAskRequest, LibraryAskResponse>(
    `/workspaces/${workspaceId}/ask`,
  );

export function useSessionPrep(workspaceId: string, sessionId: string | null) {
  const { data, error, isLoading } = useSWR<SessionPrepResponse, ApiError>(
    sessionId ? `/workspaces/${workspaceId}/sessions/${sessionId}/prep` : null,
    { revalidateIfStale: false },
  );
  return { prep: data, error, isLoading };
}

export function useKeyTerms(paperId: string) {
  const { data, isLoading } = useSWR<KeyTermListResponse, ApiError>(
    `/papers/${paperId}/ai/terms`,
    { revalidateIfStale: false },
  );
  return { terms: data?.terms, isLoading };
}

export function useCollaborators() {
  const { data, isLoading } = useSWR<
    CollaboratorSuggestionListResponse,
    ApiError
  >('/me/collaborators', { revalidateIfStale: false });
  return { suggestions: data?.suggestions, isLoading };
}

export function useAiUsage(workspaceId: string) {
  const { data, mutate } = useSWR<AiUsageResponse, ApiError>(
    `/workspaces/${workspaceId}/ai/usage`,
  );
  return { usage: data, refresh: mutate };
}
