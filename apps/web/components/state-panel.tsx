'use client';

import { AlertTriangle, Inbox, RotateCw, SearchX } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';

/** Empty, blocked and error states: say what happened and what to do next. */
export function StatePanel({
  kind = 'empty',
  title,
  children,
  action,
  className,
}: {
  kind?: 'empty' | 'no-results' | 'error';
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  const Icon =
    kind === 'error' ? AlertTriangle : kind === 'no-results' ? SearchX : Inbox;
  return (
    <div
      role={kind === 'error' ? 'alert' : undefined}
      className={cn(
        'flex flex-col items-center rounded-3xl border border-dashed border-gray-300 bg-card/60 px-6 py-12 text-center',
        className,
      )}
    >
      <Icon
        className={cn(
          'mb-3 h-6 w-6',
          kind === 'error' ? 'text-error' : 'text-gray-500',
        )}
      />
      <p className="font-medium text-ink">{title}</p>
      {children && (
        <div className="mt-1 max-w-md text-sm text-gray-600">{children}</div>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** What the API said, or our own words when it did not answer at all. */
export function ErrorPanel({
  error,
  className,
}: {
  error: unknown;
  className?: string;
}) {
  const status = error instanceof ApiError ? error.status : 0;
  // A browser's own text ("Failed to fetch") does not help a reader
  const message =
    error instanceof ApiError
      ? error.message
      : 'The server did not answer. Check your connection, then reload the page.';
  const canReload = status >= 500 || status === 0;
  const title =
    status === 404
      ? 'Not found'
      : status === 403
        ? 'You don’t have access'
        : 'This section could not load';
  return (
    <StatePanel
      kind="error"
      title={title}
      className={className}
      action={
        canReload && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => window.location.reload()}
          >
            <RotateCw /> Reload the page
          </Button>
        )
      }
    >
      {message}
    </StatePanel>
  );
}
