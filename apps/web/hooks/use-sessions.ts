'use client';

import useSWR, { mutate as globalMutate } from 'swr';
import { useCallback } from 'react';
import type {
  ClubSessionCreateBody,
  ClubSessionListResponse,
  ClubSessionResponse,
} from '@repo/contracts';
import { apiPatch, apiPost, type ApiError } from '@/lib/api';

const MY_SESSIONS = '/me/sessions';
const clubSessions = (workspaceId: string) =>
  `/workspaces/${workspaceId}/sessions`;

/** Upcoming sessions across all the caller's workspaces, or one workspace. */
export function useSessions(workspaceId?: string) {
  const key = workspaceId ? clubSessions(workspaceId) : MY_SESSIONS;
  const { data, error, isLoading } = useSWR<ClubSessionListResponse, ApiError>(
    key,
  );
  return { sessions: data?.sessions, error, isLoading };
}

/** Schedule a session, or edit the one named; for moderators and admins. */
export function useSaveSession(workspaceId: string, sessionId?: string) {
  return useCallback(
    async (body: ClubSessionCreateBody) => {
      const path = clubSessions(workspaceId);
      const saved = sessionId
        ? await apiPatch<ClubSessionResponse>(`${path}/${sessionId}`, body)
        : await apiPost<ClubSessionResponse>(path, body);
      await Promise.all([globalMutate(path), globalMutate(MY_SESSIONS)]);
      return saved;
    },
    [workspaceId, sessionId],
  );
}
