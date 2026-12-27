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

/** The lists a paper is in after a change, from those it was in. */
type ListChange = (paperId: string, listIds: string[]) => string[];

/** The view with the change made to the lists of every paper it shows. */
function withSavedLists(view: PaperView, change: ListChange): PaperView {
  const mark = <T extends { id: string; viewerCollectionIds: string[] }>(
    paper: T,
  ): T => ({
    ...paper,
    viewerCollectionIds: change(paper.id, paper.viewerCollectionIds),
  });
  const markPage = (page: PaperFeedResponse) => ({
    ...page,
    papers: page.papers.map(mark),
  });
  if (Array.isArray(view)) return view.map(markPage);
  if ('papers' in view) return markPage(view);
  if ('similar' in view) {
    return { ...mark(view), similar: view.similar.map(mark) };
  }
  if (!view.paperId) return view; // a private draft is in no list
  return {
    ...view,
    viewerCollectionIds: change(view.paperId, view.viewerCollectionIds),
  };
}

/**
 * Writes a change of reading lists into every cached view of a paper.
 * Refreshing reloads only what is on screen, and a page opened again must not
 * offer the old lists: a save sends all of them, so it would undo the change.
 */
function useWriteSavedLists() {
  const { mutate, cache } = useSWRConfig();
  return useCallback(
    (change: ListChange) =>
      Promise.all(
        [...cache.keys()]
          .filter((key) => PAPER_VIEWS.test(key) && cache.get(key)?.data)
          .map((key) =>
            mutate<PaperView>(
              key,
              (view) => view && withSavedLists(view, change),
              { revalidate: false },
            ),
          ),
      ),
    [mutate, cache],
  );
}

/** Replaces the reading lists a paper is in. */
export function useSetPaperCollections() {
  const writeSavedLists = useWriteSavedLists();
  const refresh = useRefreshLibrary();
  return useCallback(
    async (paperId: string, collectionIds: string[]) => {
      const saved = await apiPut<PaperSaveResponse>(
        `/papers/${paperId}/collections`,
        { collectionIds },
      );
      await writeSavedLists((id, listIds) =>
        id === paperId ? saved.collectionIds : listIds,
      );
      void refresh();
      return saved.collectionIds;
    },
    [writeSavedLists, refresh],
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
  const writeSavedLists = useWriteSavedLists();
  const refresh = useRefreshLibrary();

  const remove = useCallback(async () => {
    const result = await apiDelete<CollectionDeleteResponse>(
      `/me/collections/${id}`,
    );
    await writeSavedLists((_, listIds) => listIds.filter((l) => l !== id));
    await refresh(`/me/collections/${id}`);
    return result;
  }, [id, writeSavedLists, refresh]);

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
        await writeSavedLists((p, listIds) =>
          p === paperId ? listIds.filter((l) => l !== id) : listIds,
        );
      } finally {
        void refresh(); // after a refusal too: the list changed somewhere else
      }
    },
    [data, id, mutate, writeSavedLists, refresh],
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
