'use client';

import useSWR from 'swr';
import type { WorkspaceListResponse } from '@repo/contracts';
import type { ApiError } from '@/lib/api';

/** The caller's workspaces: drives the switcher and slug → id lookups. */
export function useMyWorkspaces() {
  const { data, error, isLoading, mutate } = useSWR<
    WorkspaceListResponse,
    ApiError
  >('/workspaces/mine');
  return { workspaces: data?.workspaces, error, isLoading, mutate };
}

export function useWorkspaceBySlug(slug: string) {
  const { workspaces, error, isLoading } = useMyWorkspaces();
  return {
    workspace: workspaces?.find((w) => w.slug === slug),
    isLoading,
    error,
    // Loaded, but the caller is not a member: treat as not found
    notFound:
      !isLoading && !!workspaces && !workspaces.some((w) => w.slug === slug),
  };
}
