'use client';

import useSWR, { useSWRConfig } from 'swr';
import { useCallback } from 'react';
import type {
  JoinRequestReviewRequest,
  MemberListResponse,
  MemberRoleUpdateRequest,
  MembershipRole,
} from '@repo/contracts';
import { apiPatch, apiPost, type ApiError } from '@/lib/api';

export function useMembers(workspaceId: string | undefined) {
  const { data, error, isLoading, mutate } = useSWR<
    MemberListResponse,
    ApiError
  >(workspaceId ? `/workspaces/${workspaceId}/members` : null);
  const { mutate: mutateKey } = useSWRConfig();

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

  // The new role shows at once and rolls back if the API refuses
  const changeRole = useCallback(
    async (userId: string, role: MembershipRole) => {
      const body: MemberRoleUpdateRequest = { role };
      await mutate(
        apiPatch<MemberListResponse>(
          `/workspaces/${workspaceId}/members/${userId}`,
          body,
        ),
        {
          optimisticData: (current) => ({
            members: (current?.members ?? []).map((m) =>
              m.user.id === userId ? { ...m, role } : m,
            ),
            joinRequests: current?.joinRequests ?? [],
          }),
          rollbackOnError: true,
          populateCache: true,
          revalidate: false,
        },
      );
      // The caller's own role comes from "my workspaces": an admin who just
      // stepped down must stop seeing the admin controls
      await mutateKey('/workspaces/mine');
    },
    [workspaceId, mutate, mutateKey],
  );

  // Puts an approval made in the last 15 minutes back in the queue
  const undo = useCallback(
    async (requestId: string) => {
      const updated = await apiPost<MemberListResponse>(
        `/workspaces/${workspaceId}/join-requests/${requestId}/undo`,
      );
      await mutate(updated, { revalidate: false });
    },
    [workspaceId, mutate],
  );

  return {
    members: data?.members,
    joinRequests: data?.joinRequests,
    error,
    isLoading,
    review,
    changeRole,
    undo,
  };
}
