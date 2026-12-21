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

  // The answer is the new list, shown at once. It is then read again, because
  // two changes at the same moment can be answered in the wrong order.
  const invite = useCallback(
    async (body: InvitationCreateRequest) => {
      const updated = await apiPost<InvitationListResponse>(path, body);
      await mutate(updated);
    },
    [path, mutate],
  );

  const withdraw = useCallback(
    async (invitationId: string) => {
      const updated = await apiDelete<InvitationListResponse>(
        `${path}/${invitationId}`,
      );
      await mutate(updated);
    },
    [path, mutate],
  );

  return { invitations: data?.invitations, error, isLoading, invite, withdraw };
}

/**
 * The invitation behind an emailed link, for the person signed in; pass null
 * to wait for sign-in. Cached per person, so switching accounts never shows
 * one person's invitation to the next.
 */
export function useInvitation(token: string | null, userId: string | null) {
  const { mutate } = useSWRConfig();
  const { data, error, isLoading } = useSWR<
    InvitationPreviewResponse,
    ApiError
  >(
    token && userId ? ['/invitations/preview', token, userId] : null,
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
    // The club's page looks itself up in this list. Emptied, not only asked
    // again: with nobody showing the list now, SWR would keep the old one and
    // the page would say that the club does not exist
    await mutate('/workspaces/mine', undefined);
    return joined;
  }, [token, mutate]);

  return { invitation: data, error, isLoading, accept };
}
