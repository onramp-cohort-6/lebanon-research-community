'use client';

import useSWR from 'swr';
import type { ClubSessionListResponse } from '@repo/contracts';
import type { ApiError } from '@/lib/api';

/** Upcoming sessions across all the caller's workspaces, or one workspace. */
export function useSessions(workspaceId?: string) {
  const key = workspaceId
    ? `/workspaces/${workspaceId}/sessions`
    : '/me/sessions';
  const { data, error, isLoading } = useSWR<ClubSessionListResponse, ApiError>(
    key,
  );
  return { sessions: data?.sessions, error, isLoading };
}
