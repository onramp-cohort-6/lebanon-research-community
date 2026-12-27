'use client';

import useSWR, { useSWRConfig } from 'swr';
import useSWRInfinite from 'swr/infinite';
import { useCallback } from 'react';
import type {
  PostCreateRequest,
  PostFeedRequest,
  PostFeedResponse,
  PostResponse,
} from '@repo/contracts';
import { apiDelete, apiPost, type ApiError } from '@/lib/api';
import { toQuery } from '@/lib/query';

const FEED_KEY = /^\$inf\$\/posts/;

/** The feed, newest first, 20 posts a page, growing with "Show more". */
export function useFeed(filters: Omit<PostFeedRequest, 'cursor'>) {
  const { data, error, isLoading, isValidating, size, setSize, mutate } =
    useSWRInfinite<PostFeedResponse, ApiError>(
      (index, previous: PostFeedResponse | null) => {
        if (index === 0) return `/posts${toQuery(filters)}`;
        if (!previous?.nextCursor) return null;
        return `/posts${toQuery({ ...filters, cursor: previous.nextCursor })}`;
      },
      // A post deleted meanwhile must not stay on a later page
      { revalidateAll: true },
    );
  return {
    posts: data?.flatMap((page) => page.posts),
    hasMore: !!data?.at(-1)?.nextCursor,
    loadingMore: isValidating && size > (data?.length ?? 0),
    showMore: () => void setSize(size + 1),
    retry: () => void mutate(),
    error,
    isLoading,
  };
}

export function usePost(id: string) {
  const { data, error } = useSWR<PostResponse, ApiError>(`/posts/${id}`);
  return { post: data, error };
}

/** Reloads the feed under every filter it was opened with. */
function useRefreshFeed() {
  const { mutate, cache } = useSWRConfig();
  return useCallback(
    () =>
      // A key filter skips "Show more" lists, so name each cached key
      Promise.all(
        [...cache.keys()]
          .filter((key) => FEED_KEY.test(key))
          .map((key) => mutate(key)),
      ),
    [mutate, cache],
  );
}

export function useCreatePost() {
  const refresh = useRefreshFeed();
  return useCallback(
    async (body: PostCreateRequest) => {
      const created = await apiPost<PostResponse>('/posts', body);
      void refresh();
      return created;
    },
    [refresh],
  );
}

export function useDeletePost() {
  const refresh = useRefreshFeed();
  return useCallback(
    async (id: string) => {
      await apiDelete<void>(`/posts/${id}`);
      void refresh();
    },
    [refresh],
  );
}
