'use client';

import { useCallback } from 'react';
import { useSWRConfig } from 'swr';
import useSWRInfinite from 'swr/infinite';
import type {
  PaperNoteCreateRequest,
  PaperNoteListResponse,
  PaperNoteResponse,
  PaperNoteUpdateRequest,
} from '@repo/contracts';
import {
  ApiError,
  apiDelete,
  apiPatch,
  apiPost,
  apiPut,
  fetcher,
} from '@/lib/api';
import { useUser } from './use-auth';

/**
 * The notes on a club's paper, newest first, with "Show more" (task-31). The
 * cache key carries the user, so one person's private notes never show to the
 * next person who signs in on this browser.
 */
export function usePaperNotes(workspaceId: string, paperId: string) {
  const { user } = useUser();
  const { mutate: mutateKey } = useSWRConfig();
  const path = `/workspaces/${workspaceId}/papers/${paperId}/notes`;
  const { data, error, isLoading, isValidating, size, setSize, mutate } =
    useSWRInfinite<PaperNoteListResponse, ApiError>(
      (index: number, previous: PaperNoteListResponse | null) => {
        if (!user) return null;
        if (index === 0) return [path, user.id];
        if (!previous?.nextCursor) return null;
        return [`${path}?cursor=${previous.nextCursor}`, user.id];
      },
      ([url]: [string, string]) => fetcher<PaperNoteListResponse>(url),
      // Every loaded page, not only the first: replies and deletions reach
      // older notes too
      { revalidateAll: true },
    );

  // Refreshed after a refusal too: the note was changed by someone else
  const change = useCallback(
    async <T>(work: Promise<T>): Promise<T> => {
      try {
        return await work;
      } finally {
        void mutate();
        void mutateKey(`/workspaces/${workspaceId}/papers`); // the library's note count
      }
    },
    [mutate, mutateKey, workspaceId],
  );

  return {
    userId: user?.id,
    pinned: data?.[0]?.pinned ?? null,
    notes: data?.flatMap((p) => p.notes),
    hasMore: !!data?.at(-1)?.nextCursor,
    loadingMore: isValidating && size > (data?.length ?? 0),
    showMore: () => void setSize(size + 1),
    error,
    isLoading,
    create: (body: PaperNoteCreateRequest) =>
      change(apiPost<PaperNoteResponse>(path, body)),
    edit: (noteId: string, body: PaperNoteUpdateRequest) =>
      change(apiPatch<PaperNoteResponse>(`${path}/${noteId}`, body)),
    remove: (noteId: string) => change(apiDelete<void>(`${path}/${noteId}`)),
    pin: (noteId: string) => change(apiPut<void>(`${path}/${noteId}/pin`)),
    unpin: (noteId: string) => change(apiDelete<void>(`${path}/${noteId}/pin`)),
  };
}
