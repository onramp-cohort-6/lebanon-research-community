'use client';

import useSWR, { useSWRConfig } from 'swr';
import { useCallback } from 'react';
import type {
  InvitationCreateRequest,
  InvitationListResponse,
  InvitationPreviewResponse,
  InvitationTokenRequest,
  WorkspaceSummaryResponse,
} from '@repo/contracts';
import { apiDelete, apiPost, type ApiError } from '@/lib/api';

/** A club's open invitations, for its admins. */
export function useInvitations(workspaceId: string) {
  const path = `/workspaces/${workspaceId}/invitations`;
  const { data, error, isLoading, mutate } = useSWR<
    InvitationListResponse,
    ApiError
  >(path);

  const invite = useCallback(
    async (body: InvitationCreateRequest) => {
      const updated = await apiPost<InvitationListResponse>(path, body);
      await mutate(updated, { revalidate: false });
    },
    [path, mutate],
  );

  const withdraw = useCallback(
    async (invitationId: string) => {
      const updated = await apiDelete<InvitationListResponse>(
        `${path}/${invitationId}`,
      );
      await mutate(updated, { revalidate: false });
    },
    [path, mutate],
  );

  return { invitations: data?.invitations, error, isLoading, invite, withdraw };
}

/** The invitation behind an emailed link; pass null to wait for sign-in. */
export function useInvitation(token: string | null) {
  const { mutate } = useSWRConfig();
  const { data, error, isLoading } = useSWR<
    InvitationPreviewResponse,
    ApiError
  >(
    token ? ['/invitations/preview', token] : null,
    () =>
      apiPost<InvitationPreviewResponse>('/invitations/preview', {
        token: token ?? '',
      } satisfies InvitationTokenRequest),
    // Accepting makes the link used: asking again would replace the answer
    { revalidateOnFocus: false, shouldRetryOnError: false },
  );

  const accept = useCallback(async () => {
    const joined = await apiPost<WorkspaceSummaryResponse>(
      '/invitations/accept',
      { token: token ?? '' } satisfies InvitationTokenRequest,
    );
    // The club's page looks itself up in this list
    await mutate('/workspaces/mine');
    return joined;
  }, [token, mutate]);

  return { invitation: data, error, isLoading, accept };
}
