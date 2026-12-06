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

/** Revalidates every view that shows saved state: feed, papers, collections. */
export function useRefreshLibrary() {
  const { mutate } = useSWRConfig();
  return useCallback(
    () =>
      mutate(
        (key) =>
          typeof key === 'string' &&
          (key.startsWith('/papers') || key.startsWith('/me/collections')),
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
  const { data, error, isLoading } = useSWR<CollectionDetailResponse, ApiError>(
    `/me/collections/${id}`,
  );
  const refresh = useRefreshLibrary();

  const remove = useCallback(async () => {
    const result = await apiDelete<CollectionDeleteResponse>(
      `/me/collections/${id}`,
    );
    await refresh();
    return result;
  }, [id, refresh]);

  return { collection: data, error, isLoading, remove };
}

export function setPaperCollections(paperId: string, collectionIds: string[]) {
  return apiPut<PaperSaveResponse>(`/papers/${paperId}/collections`, {
    collectionIds,
  });
}
