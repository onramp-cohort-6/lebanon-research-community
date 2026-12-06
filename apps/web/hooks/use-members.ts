'use client';

import useSWR from 'swr';
import { useCallback } from 'react';
import type {
  JoinRequestReviewRequest,
  MemberListResponse,
} from '@repo/contracts';
import { apiPatch, type ApiError } from '@/lib/api';

export function useMembers(workspaceId: string | undefined) {
  const { data, error, isLoading, mutate } = useSWR<
    MemberListResponse,
    ApiError
  >(workspaceId ? `/workspaces/${workspaceId}/members` : null);

  const review = useCallback(
    async (requestId: string, body: JoinRequestReviewRequest) => {
      const updated = await apiPatch<MemberListResponse>(
        `/workspaces/${workspaceId}/join-requests/${requestId}`,
        body,
      );
      await mutate(updated, { revalidate: false });
      return updated;
    },
    [workspaceId, mutate],
  );

  return {
    members: data?.members,
    joinRequests: data?.joinRequests,
    error,
    isLoading,
    review,
  };
}
