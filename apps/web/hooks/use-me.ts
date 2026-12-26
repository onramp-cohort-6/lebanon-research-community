'use client';

import { useCallback } from 'react';
import { mutate } from 'swr';
import type { MeUpdateRequest, UserResponse } from '@repo/contracts';
import { apiDelete, apiPatch, apiPut } from '@/lib/api';
import { uploadFile } from '@/lib/upload';

// The directory and connection lists after their first page. The first page and
// profiles are fetched again when opened; a later "Show more" page is not
const LATER_PAGES = /^\/researchers\b.*[?&]cursor=/;

/**
 * Saves the first-visit form or a profile edit, then refreshes /auth/me and
 * drops the cached pages that may show the old profile.
 */
export function useUpdateMe() {
  return useCallback(async (body: MeUpdateRequest) => {
    const user = await apiPatch<UserResponse>('/me', body);
    await mutate('/auth/me', user, { revalidate: false });
    await mutate(
      (key) => typeof key === 'string' && LATER_PAGES.test(key),
      undefined,
      { revalidate: false },
    );
    return user;
  }, []);
}

/** Uploads a photo and makes it the profile photo, or removes it. */
export function useAvatar() {
  const save = async (request: Promise<UserResponse>) => {
    const user = await request;
    await mutate('/auth/me', user, { revalidate: false });
    return user;
  };
  const upload = useCallback(async (file: File) => {
    const uploaded = await uploadFile(file, 'AVATAR');
    return save(apiPut<UserResponse>('/me/avatar', { fileId: uploaded.id }));
  }, []);
  const remove = useCallback(
    () => save(apiDelete<UserResponse>('/me/avatar')),
    [],
  );
  return { upload, remove };
}
