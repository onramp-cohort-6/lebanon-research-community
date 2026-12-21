'use client';

import useSWR from 'swr';
import { useCallback } from 'react';
import type {
  EmailPreferencesResponse,
  EmailPreferencesUpdateRequest,
} from '@repo/contracts';
import { apiPost, apiPut, type ApiError } from '@/lib/api';
import type { EmailChoices } from '@/lib/email-categories';

const KEY = '/me/email-preferences';

/** The categories to change; the ones left out keep their saved value. */
export type EmailPreferencesChange = Partial<EmailChoices> & {
  source: EmailPreferencesUpdateRequest['source'];
};

// Every save on the page (the popover and Settings) waits for the one before,
// so the cache gets the results in the order the server committed them and a
// late answer never puts an old value back on screen. Each save sends only
// the choices it changes; the server keeps the rest as they are stored.
let saves: Promise<unknown> = Promise.resolve();

/** The caller's email choices, and whether to show the consent popover. */
export function useEmailPreferences() {
  const { data, error, isLoading, mutate } = useSWR<
    EmailPreferencesResponse,
    ApiError
  >(KEY);

  const save = useCallback(
    (change: EmailPreferencesChange) => {
      const turn = saves.then(async () => {
        const body: EmailPreferencesUpdateRequest = change;
        const result = await apiPut<EmailPreferencesResponse>(KEY, body);
        await mutate(result, { revalidate: false });
        return result;
      });
      // A failed save must not block the ones after it
      saves = turn.catch(() => undefined);
      return turn;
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

  // The popover appeared: the 60 days start now, even if it is ignored. The
  // cache keeps askNow, so the open card can still be answered.
  const markShown = useCallback(async () => {
    await apiPost(`${KEY}/shown`);
  }, []);

  return {
    preferences: data,
    error,
    isLoading,
    save,
    dismiss,
    markShown,
    retry: () => mutate(),
  };
}
