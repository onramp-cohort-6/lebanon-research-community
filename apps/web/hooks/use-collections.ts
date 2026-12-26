'use client';

import useSWR, { useSWRConfig } from 'swr';
import { useCallback } from 'react';
import type {
  CollectionCreateRequest,
  CollectionDeleteResponse,
  CollectionDetailResponse,
  CollectionListResponse,
  CollectionResponse,
  PaperDetailResponse,
  PaperFeedResponse,
  PaperReaderResponse,
  PaperSaveResponse,
} from '@repo/contracts';
import { apiDelete, apiPost, apiPut, type ApiError } from '@/lib/api';

// Cache entries holding papers with their saved state: the lists ("$inf$" marks
// the "Show more" ones), the paper page and the club reader
const PAPER_VIEWS = /^(\$inf\$)?\/papers|^\/workspaces\/.+\/text$/;
type PaperView =
  | PaperFeedResponse[]
  | PaperFeedResponse
  | PaperDetailResponse
  | PaperReaderResponse;

/**
 * Revalidates every view that shows saved state: papers, the club
 * reader and collections. `except` is a list that no longer exists.
 */
export function useRefreshLibrary() {
  const { mutate, cache } = useSWRConfig();
  return useCallback(
    (except?: string) =>
      // A key filter skips "Show more" lists, so name each cached key
      Promise.all(
        [...cache.keys()]
          .filter(
            (key) =>
              key !== except &&
              (PAPER_VIEWS.test(key) || key.startsWith('/me/collections')),
          )
          .map((key) => mutate(key)),
      ),
    [mutate, cache],
  );
}

/** The view with the paper's lists replaced wherever it shows that paper. */
function withSavedLists(
  view: PaperView,
  paperId: string,
  viewerCollectionIds: string[],
): PaperView {
  const mark = <T extends { id: string }>(paper: T): T =>
    paper.id === paperId ? { ...paper, viewerCollectionIds } : paper;
  const markPage = (page: PaperFeedResponse) => ({
    ...page,
    papers: page.papers.map(mark),
  });
  if (Array.isArray(view)) return view.map(markPage);
  if ('papers' in view) return markPage(view);
  if ('similar' in view) {
    return { ...mark(view), similar: view.similar.map(mark) };
  }
  return view.paperId === paperId ? { ...view, viewerCollectionIds } : view;
}

/**
 * Replaces the reading lists a paper is in. Refreshing reloads only what is on
 * screen, so the result is also written into every cached view: a list opened
 * again must not offer the old lists, or the next save would drop the paper
 * from the new ones.
 */
export function useSetPaperCollections() {
  const { mutate, cache } = useSWRConfig();
  const refresh = useRefreshLibrary();
  return useCallback(
    async (paperId: string, collectionIds: string[]) => {
      const saved = await apiPut<PaperSaveResponse>(
        `/papers/${paperId}/collections`,
        { collectionIds },
      );
      await Promise.all(
        [...cache.keys()]
          .filter((key) => PAPER_VIEWS.test(key) && cache.get(key)?.data)
          .map((key) =>
            mutate<PaperView>(
              key,
              (view) =>
                view && withSavedLists(view, paperId, saved.collectionIds),
              { revalidate: false },
            ),
          ),
      );
      void refresh();
      return saved.collectionIds;
    },
    [mutate, cache, refresh],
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
