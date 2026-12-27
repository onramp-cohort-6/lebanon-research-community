'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Bell } from 'lucide-react';
import { useNotifications } from '@/hooks/use-personal';
import { timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';

export function NotificationsMenu() {
  const [open, setOpen] = useState(false);
  const { notifications, unreadCount, error, retry, markAllRead } =
    useNotifications();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={
          unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'
        }
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <Bell className="h-[18px] w-[18px]" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-cedar-700 px-1 text-[10px] font-semibold text-white">
            {unreadCount}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[min(22rem,calc(100vw-2rem))] rounded-2xl p-0"
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <p className="text-sm font-semibold">Notifications</p>
          {unreadCount > 0 && (
            <button
              onClick={markAllRead}
              className="text-xs font-medium text-cedar-700 hover:underline"
            >
              Mark all as read
            </button>
          )}
        </div>
        <ul className="max-h-96 overflow-y-auto">
          {notifications?.length ? (
            notifications.map((n) => (
              <li key={n.id}>
                <Link
                  href={n.href}
                  onClick={() => setOpen(false)}
                  className={cn(
                    'flex gap-3 px-4 py-3 hover:bg-muted',
                    !n.read && 'bg-cedar-50/60',
                  )}
                >
                  <span
                    className={cn(
                      'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                      n.read ? 'bg-transparent' : 'bg-cedar-700',
                    )}
                  />
                  <span className="min-w-0">
                    <span className="block text-sm leading-snug">{n.text}</span>
                    <span className="text-xs text-muted-foreground">
                      {timeAgo(n.createdAt)}
                    </span>
                  </span>
                </Link>
              </li>
            ))
          ) : (
            <li className="px-4 py-4 text-center text-sm text-muted-foreground">
              {notifications ? (
                'No notifications yet.'
              ) : error ? (
                <>
                  Your notifications could not be loaded.{' '}
                  <button
                    type="button"
                    onClick={retry}
                    className="font-medium text-cedar-700 hover:underline"
                  >
                    Try again
                  </button>
                </>
              ) : (
                'Loading…'
              )}
            </li>
          )}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
