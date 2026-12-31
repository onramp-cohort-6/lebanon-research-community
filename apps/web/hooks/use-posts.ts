'use client';

import useSWR, { useSWRConfig } from 'swr';
import useSWRInfinite from 'swr/infinite';
import { useCallback } from 'react';
import type {
  PostCommentCreateRequest,
  PostCommentListResponse,
  PostCommentResponse,
  PostCreateRequest,
  PostFeedRequest,
  PostFeedResponse,
  PostReactionResponse,
  PostReactionType,
  PostResponse,
} from '@repo/contracts';
import { apiDelete, apiPost, apiPut, type ApiError } from '@/lib/api';
import { toQuery } from '@/lib/query';

// The "Show more" lists of posts: the feed under any filter, and saved posts
const FEED_KEY = /^\$inf\$\/posts(\?|$)/;
const SAVED_KEY = /^\$inf\$\/me\/saved-posts/;

/** A list of posts, 20 a page, growing with "Show more". */
function usePostPages(path: string, query: Omit<PostFeedRequest, 'cursor'>) {
  const { data, error, isValidating, size, setSize, mutate } = useSWRInfinite<
    PostFeedResponse,
    ApiError
  >(
    (index, previous: PostFeedResponse | null) => {
      if (index === 0) return `${path}${toQuery(query)}`;
      if (!previous?.nextCursor) return null;
      return `${path}${toQuery({ ...query, cursor: previous.nextCursor })}`;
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
  };
}

/** The feed, newest first. */
export function useFeed(filters: Omit<PostFeedRequest, 'cursor'>) {
  return usePostPages('/posts', filters);
}

/** My saved posts, newest saved first. */
export function useSavedPosts() {
  return usePostPages('/me/saved-posts', {});
}

export function usePost(id: string) {
  const { data, error } = useSWR<PostResponse, ApiError>(`/posts/${id}`);
  return { post: data, error };
}

/** Reloads the lists whose key matches, under every filter they were opened with. */
function useRefreshLists() {
  const { mutate, cache } = useSWRConfig();
  return useCallback(
    (...keys: RegExp[]) =>
      // A key filter skips "Show more" lists, so name each cached key
      Promise.all(
        [...cache.keys()]
          .filter((key) => keys.some((pattern) => pattern.test(key)))
          .map((key) => mutate(key)),
      ),
    [mutate, cache],
  );
}

/**
 * Changes one post wherever it is on screen or cached. A change makes SWR drop
 * the answer of a request already on its way, so what was loading loads again.
 */
function usePatchPost() {
  const { mutate, cache } = useSWRConfig();
  return useCallback(
    (id: string, change: (post: PostResponse) => Partial<PostResponse>) => {
      const patch = (post: PostResponse) =>
        post.id === id ? { ...post, ...change(post) } : post;
      const patchKey = <T>(key: string, patchData: (data: T) => T) => {
        const { data, isValidating = false } = cache.get(key) ?? {};
        if (data !== undefined) {
          void mutate<T>(key, (current) => current && patchData(current), {
            revalidate: isValidating,
          });
        } else if (isValidating) {
          void mutate(key);
        }
      };
      for (const key of cache.keys()) {
        if (!FEED_KEY.test(key) && !SAVED_KEY.test(key)) continue;
        patchKey<PostFeedResponse[]>(key, (pages) =>
          pages.map((page) => ({ ...page, posts: page.posts.map(patch) })),
        );
      }
      patchKey<PostResponse>(`/posts/${id}`, patch);
    },
    [mutate, cache],
  );
}

export function useCreatePost() {
  const refresh = useRefreshLists();
  return useCallback(
    async (body: PostCreateRequest) => {
      const created = await apiPost<PostResponse>('/posts', body);
      void refresh(FEED_KEY);
      return created;
    },
    [refresh],
  );
}

export function useDeletePost() {
  const refresh = useRefreshLists();
  return useCallback(
    async (id: string) => {
      await apiDelete<void>(`/posts/${id}`);
      void refresh(FEED_KEY, SAVED_KEY);
    },
    [refresh],
  );
}

/** The reaction counts after the reader's one reaction becomes `next`. */
function withReaction(
  { reactions, viewerReaction }: PostReactionResponse,
  next: PostReactionType | null,
): PostReactionResponse {
  const change = (type: PostReactionType) =>
    Number(next === type) - Number(viewerReaction === type);
  return {
    reactions: {
      like: reactions.like + change('LIKE'),
      congratulate: reactions.congratulate + change('CONGRATULATE'),
    },
    viewerReaction: next,
  };
}

/** Sets or, with null, removes the reader's reaction. Shown at once, undone if refused. */
export function useReact() {
  const patch = usePatchPost();
  return useCallback(
    async (post: PostResponse, next: PostReactionType | null) => {
      const path = `/posts/${post.id}/reaction`;
      patch(post.id, (current) => withReaction(current, next));
      try {
        const saved = await (next
          ? apiPut<PostReactionResponse>(path, { type: next })
          : apiDelete<PostReactionResponse>(path));
        patch(post.id, () => saved);
      } catch (e) {
        patch(post.id, () => ({
          reactions: post.reactions,
          viewerReaction: post.viewerReaction,
        }));
        throw e;
      }
    },
    [patch],
  );
}

export function useSavePost() {
  const patch = usePatchPost();
  const refresh = useRefreshLists();
  return useCallback(
    async (id: string, saved: boolean) => {
      patch(id, () => ({ viewerHasSaved: saved }));
      try {
        const path = `/posts/${id}/save`;
        await (saved ? apiPut<void>(path) : apiDelete<void>(path));
        void refresh(SAVED_KEY);
      } catch (e) {
        patch(id, () => ({ viewerHasSaved: !saved }));
        throw e;
      }
    },
    [patch, refresh],
  );
}

/** A post's comments, newest first, with "Show more". */
export function useComments(postId: string) {
  const path = `/posts/${postId}/comments`;
  const patch = usePatchPost();
  const { data, error, isValidating, size, setSize, mutate } = useSWRInfinite<
    PostCommentListResponse,
    ApiError
  >(
    (index, previous: PostCommentListResponse | null) => {
      if (index === 0) return path;
      if (!previous?.nextCursor) return null;
      return `${path}?cursor=${previous.nextCursor}`;
    },
    // Replies and deletions reach older comments too
    { revalidateAll: true },
  );

  // Reloaded after a refusal too: the comment was changed by someone else
  const change = async <T>(work: Promise<T>): Promise<T> => {
    try {
      return await work;
    } finally {
      void mutate().then((pages) => {
        const total = pages?.[0]?.total;
        if (total !== undefined) patch(postId, () => ({ commentCount: total }));
      });
    }
  };

  return {
    comments: data?.flatMap((page) => page.comments),
    total: data?.[0]?.total,
    hasMore: !!data?.at(-1)?.nextCursor,
    loadingMore: isValidating && size > (data?.length ?? 0),
    showMore: () => void setSize(size + 1),
    error,
    add: (body: PostCommentCreateRequest) =>
      change(apiPost<PostCommentResponse>(path, body)),
    remove: (id: string) => change(apiDelete<void>(`${path}/${id}`)),
  };
}
