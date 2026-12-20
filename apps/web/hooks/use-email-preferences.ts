'use client';

import useSWR from 'swr';
import { useCallback } from 'react';
import type {
  EmailPreferencesResponse,
  EmailPreferencesUpdateRequest,
} from '@repo/contracts';
import { apiPost, apiPut, type ApiError } from '@/lib/api';

const KEY = '/me/email-preferences';

/** The caller's email choices, and whether to show the consent popover. */
export function useEmailPreferences() {
  const { data, error, isLoading, mutate } = useSWR<
    EmailPreferencesResponse,
    ApiError
  >(KEY);

  const save = useCallback(
    async (body: EmailPreferencesUpdateRequest) => {
      const result = await apiPut<EmailPreferencesResponse>(KEY, body);
      await mutate(result, { revalidate: false });
      return result;
    },
    [mutate],
  );

  // "Not now": the server remembers it for 60 days; hide the card at once
  const dismiss = useCallback(async () => {
    await apiPost(`${KEY}/dismiss`);
    await mutate((current) => current && { ...current, askNow: false }, {
      revalidate: false,
    });
  }, [mutate]);

  return { preferences: data, error, isLoading, save, dismiss };
}
