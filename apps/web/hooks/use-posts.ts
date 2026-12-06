'use client';

import useSWR, { useSWRConfig } from 'swr';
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
  PostSaveResponse,
} from '@repo/contracts';
import { apiDelete, apiPost, apiPut, type ApiError } from '@/lib/api';
import { toQuery } from '@/lib/query';

/** Revalidates every list or page that shows posts. */
export function useRefreshPosts() {
  const { mutate } = useSWRConfig();
  return useCallback(
    () =>
      mutate(
        (key) =>
          typeof key === 'string' &&
          (key.startsWith('/posts') || key.startsWith('/me/saved-posts')),
      ),
    [mutate],
  );
}

export function usePosts(params: PostFeedRequest) {
  const { data, error, isLoading } = useSWR<PostFeedResponse, ApiError>(
    `/posts${toQuery(params)}`,
    { keepPreviousData: true },
  );
  return { posts: data?.posts, error, isLoading };
}

export function useSavedPosts() {
  const { data, error, isLoading } = useSWR<PostFeedResponse, ApiError>(
    '/me/saved-posts',
  );
  return { posts: data?.posts, error, isLoading };
}

export function usePost(id: string) {
  const { data, error, isLoading } = useSWR<PostResponse, ApiError>(
    `/posts/${id}`,
  );
  return { post: data, error, isLoading };
}

export function useCreatePost() {
  const refresh = useRefreshPosts();
  return useCallback(
    async (body: PostCreateRequest) => {
      const created = await apiPost<PostResponse>('/posts', body);
      await refresh();
      return created;
    },
    [refresh],
  );
}

export function setReaction(postId: string, type: PostReactionType | null) {
  return type
    ? apiPut<PostReactionResponse>(`/posts/${postId}/reaction`, { type })
    : apiDelete<PostReactionResponse>(`/posts/${postId}/reaction`);
}

export function setSaved(postId: string, saved: boolean) {
  return saved
    ? apiPut<PostSaveResponse>(`/posts/${postId}/save`)
    : apiDelete<PostSaveResponse>(`/posts/${postId}/save`);
}

export function useComments(postId: string) {
  const { data, error, isLoading, mutate } = useSWR<
    PostCommentListResponse,
    ApiError
  >(`/posts/${postId}/comments`);
  const refresh = useRefreshPosts();

  const post = useCallback(
    async (body: PostCommentCreateRequest) => {
      const result = await apiPost<PostCommentResponse>(
        `/posts/${postId}/comments`,
        body,
      );
      await Promise.all([mutate(), refresh()]);
      return result;
    },
    [postId, mutate, refresh],
  );

  return {
    comments: data?.comments,
    total: data?.total,
    error,
    isLoading,
    post,
  };
}
