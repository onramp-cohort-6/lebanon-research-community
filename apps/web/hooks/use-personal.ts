'use client';

import useSWR from 'swr';
import { useCallback } from 'react';
import type { NotificationListResponse } from '@repo/contracts';
import { apiPut, type ApiError } from '@/lib/api';

export function useNotifications() {
  const { data, error, mutate } = useSWR<NotificationListResponse, ApiError>(
    '/me/notifications',
    { refreshInterval: 60_000 },
  );
  const markAllRead = useCallback(async () => {
    await apiPut('/me/notifications/read');
    await mutate();
  }, [mutate]);
  return {
    notifications: data?.notifications,
    unreadCount: data?.unreadCount ?? 0,
    error,
    retry: () => mutate(),
    markAllRead,
  };
}
