'use client';

import useSWR, { useSWRConfig } from 'swr';
import { useCallback } from 'react';
import type {
  CollectionCreateRequest,
  CollectionDeleteResponse,
  CollectionDetailResponse,
  CollectionListResponse,
  CollectionResponse,
  PaperSaveResponse,
} from '@repo/contracts';
import { apiDelete, apiPost, apiPut, type ApiError } from '@/lib/api';

/**
 * Revalidates every view that shows saved state: feed, papers, the club
 * reader and collections. `except` is a list that no longer exists.
 */
export function useRefreshLibrary() {
  const { mutate } = useSWRConfig();
  return useCallback(
    (except?: string) =>
      mutate(
        (key) =>
          typeof key === 'string' &&
          key !== except &&
          (key.startsWith('/papers') ||
            key.startsWith('/me/collections') ||
            (key.startsWith('/workspaces/') && key.endsWith('/text'))),
      ),
    [mutate],
  );
}

export function useCollections() {
  const { data, error, isLoading, mutate } = useSWR<
    CollectionListResponse,
    ApiError
  >('/me/collections');

  const create = useCallback(
    async (body: CollectionCreateRequest) => {
      const created = await apiPost<CollectionResponse>(
        '/me/collections',
        body,
      );
      await mutate();
      return created;
    },
    [mutate],
  );

  return { collections: data?.collections, error, isLoading, create };
}

export function useCollection(id: string) {
  const { data, error, isLoading, mutate } = useSWR<
    CollectionDetailResponse,
    ApiError
  >(`/me/collections/${id}`);
  const refresh = useRefreshLibrary();

  const remove = useCallback(async () => {
    const result = await apiDelete<CollectionDeleteResponse>(
      `/me/collections/${id}`,
    );
    await refresh(`/me/collections/${id}`);
    return result;
  }, [id, refresh]);

  /** Shows the new order at once; a refusal puts the old one back. */
  const reorder = useCallback(
    async (paperIds: string[]) => {
      if (!data) return;
      const byId = new Map(data.papers.map((p) => [p.id, p]));
      try {
        await mutate(
          apiPut<CollectionDetailResponse>(`/me/collections/${id}/order`, {
            paperIds,
          }),
          {
            optimisticData: {
              ...data,
              papers: paperIds.flatMap((paperId) => byId.get(paperId) ?? []),
            },
            rollbackOnError: true,
            revalidate: false,
          },
        );
      } catch (e) {
        void mutate(); // the list changed somewhere else
        throw e;
      }
      void refresh(`/me/collections/${id}`); // the covers on the library page
    },
    [data, id, mutate, refresh],
  );

  /** Drops the row at once; a refusal puts it back. */
  const removePaper = useCallback(
    async (paperId: string) => {
      if (!data) return;
      const papers = data.papers.filter((p) => p.id !== paperId);
      try {
        await mutate(
          async () => {
            await apiDelete<void>(`/me/collections/${id}/papers/${paperId}`);
            return { ...data, paperCount: papers.length, papers };
          },
          {
            optimisticData: { ...data, paperCount: papers.length, papers },
            rollbackOnError: true,
            revalidate: false,
          },
        );
      } finally {
        void refresh(); // after a refusal too: the list changed somewhere else
      }
    },
    [data, id, mutate, refresh],
  );

  return {
    collection: data,
    error,
    isLoading,
    remove,
    reorder,
    removePaper,
  };
}

export function setPaperCollections(paperId: string, collectionIds: string[]) {
  return apiPut<PaperSaveResponse>(`/papers/${paperId}/collections`, {
    collectionIds,
  });
}
