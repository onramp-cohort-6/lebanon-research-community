'use client';

import useSWR, { useSWRConfig } from 'swr';
import { useCallback } from 'react';
import type {
  ConnectionListResponse,
  ConnectionRequestListRequest,
  ConnectionRequestListResponse,
  ConnectionStateResponse,
} from '@repo/contracts';
import { apiDelete, apiPost, type ApiError } from '@/lib/api';
import { toQuery } from '@/lib/query';

export type ConnectionAction = 'connect' | 'accept' | 'decline' | 'withdraw';

/**
 * The four connection actions on one person (task-11). After each one, every
 * view that may show that person's state refreshes: their profile, the
 * requests page with its badge, and connection lists.
 */
export function useConnectionActions() {
  const { mutate } = useSWRConfig();

  return useCallback(
    async (
      personId: string,
      action: ConnectionAction,
    ): Promise<ConnectionStateResponse> => {
      const base = `/researchers/${personId}/connection`;
      const state =
        action === 'withdraw'
          ? await apiDelete<ConnectionStateResponse>(base)
          : await apiPost<ConnectionStateResponse>(
              action === 'connect' ? base : `${base}/${action}`,
            );
      await mutate(
        (key) =>
          typeof key === 'string' &&
          (key === `/researchers/${personId}` ||
            key.startsWith('/me/connection-requests') ||
            /^\/researchers\/[^/]+\/connections/.test(key)),
      );
      return state;
    },
    [mutate],
  );
}

/**
 * Requests waiting for me, or that I sent; counts feed the tabs and badge.
 * Pass null to wait (e.g. until the user is known).
 */
export function useConnectionRequests(
  params: ConnectionRequestListRequest | null,
) {
  const { data, error, isLoading } = useSWR<
    ConnectionRequestListResponse,
    ApiError
  >(params ? `/me/connection-requests${toQuery(params)}` : null, {
    keepPreviousData: true,
  });
  return { data, error, isLoading };
}

/** A researcher's connections, newest first. Pass no id to wait. */
export function useConnections(personId: string | undefined, page = 1) {
  const { data, error, isLoading } = useSWR<ConnectionListResponse, ApiError>(
    personId
      ? `/researchers/${personId}/connections${toQuery({ page: page > 1 ? page : undefined })}`
      : null,
    { keepPreviousData: true },
  );
  return { data, error, isLoading };
}
