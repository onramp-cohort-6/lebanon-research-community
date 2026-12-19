'use client';

import useSWRInfinite from 'swr/infinite';
import useSWR, { useSWRConfig } from 'swr';
import { useCallback } from 'react';
import type {
  ConnectionAnswerRequest,
  ConnectionRemoveRequest,
  ConnectionListResponse,
  ConnectionRequestListRequest,
  ConnectionRequestListResponse,
  ConnectionStateResponse,
} from '@repo/contracts';
import { ApiError, apiDelete, apiPost } from '@/lib/api';
import { toQuery } from '@/lib/query';

export type ConnectionAction =
  'connect' | 'accept' | 'decline' | 'withdraw' | 'remove';

// Cache entries that can show someone's connection state; "$inf$" marks the
// "Show more" lists
const AFFECTED =
  /^(\$inf\$)?(\/me\/connection-requests|\/researchers\/[^/?]+\/connections)/;

/**
 * The connection actions on one person (task-11; remove, task-66). Withdraw
 * and remove are one DELETE that names what it removes, so a stale screen
 * never ends a connection it meant to withdraw, or the reverse. Accept and
 * decline
 * name the request they answer, so a newer request is never answered by
 * mistake. Afterwards every view that may show that person's state
 * refreshes: their profile, the requests page with its badge, and lists.
 */
export function useConnectionActions() {
  const { mutate, cache } = useSWRConfig();

  return useCallback(
    async (
      personId: string,
      action: ConnectionAction,
      requestId?: string | null,
    ): Promise<ConnectionStateResponse> => {
      const base = `/researchers/${personId}/connection`;
      // A key filter skips "Show more" lists, so name each cached key
      const refresh = () =>
        Promise.all(
          [...cache.keys()]
            .filter((k) => k === `/researchers/${personId}` || AFFECTED.test(k))
            .map((k) => mutate(k)),
        );
      let state: ConnectionStateResponse;
      try {
        if (action === 'withdraw' || action === 'remove') {
          const query: ConnectionRemoveRequest = {
            target: action === 'remove' ? 'CONNECTION' : 'REQUEST',
          };
          state = await apiDelete<ConnectionStateResponse>(
            `${base}${toQuery(query)}`,
          );
        } else if (action === 'connect') {
          state = await apiPost<ConnectionStateResponse>(base);
        } else {
          const body: ConnectionAnswerRequest = {
            requestId: requestId ?? '',
          };
          state = await apiPost<ConnectionStateResponse>(
            `${base}/${action}`,
            body,
          );
        }
      } catch (error) {
        // 404 or 409: the pair changed elsewhere (the other person acted
        // first). Show its real state before reporting the error
        if (
          error instanceof ApiError &&
          (error.status === 404 || error.status === 409)
        ) {
          await refresh();
        }
        throw error;
      }
      await refresh();
      return state;
    },
    [mutate, cache],
  );
}

/** Both request counts, for the tabs and the account menu badge. */
export function useConnectionRequestCounts(enabled = true) {
  const { data } = useSWR<ConnectionRequestListResponse, ApiError>(
    enabled ? '/me/connection-requests' : null,
  );
  return data?.counts;
}

/**
 * A list that grows with "Show more": each page asks for the rows after the
 * last one it has, so answering a request never makes anyone get skipped.
 */
function usePagedList<T extends ConnectionListResponse>(path: string | null) {
  const { data, error, isLoading, isValidating, size, setSize } =
    useSWRInfinite<T, ApiError>((index, previous: T | null) => {
      if (!path) return null;
      if (index === 0) return path;
      if (!previous?.nextCursor) return null;
      const join = path.includes('?') ? '&' : '?';
      return `${path}${join}cursor=${previous.nextCursor}`;
    });
  return {
    items: data?.flatMap((p) => p.items),
    total: data?.[0]?.total,
    hasMore: !!data?.at(-1)?.nextCursor,
    loadingMore: isValidating && size > (data?.length ?? 0),
    showMore: () => void setSize(size + 1),
    error,
    isLoading,
  };
}

/** Requests waiting for me, or that I sent, newest first. */
export function useConnectionRequests(
  direction: NonNullable<ConnectionRequestListRequest['direction']>,
) {
  return usePagedList<ConnectionRequestListResponse>(
    `/me/connection-requests${toQuery({ direction })}`,
  );
}

/** A researcher's connections, newest first. Pass no id to wait. */
export function useConnections(personId: string | undefined) {
  return usePagedList<ConnectionListResponse>(
    personId ? `/researchers/${personId}/connections` : null,
  );
}
