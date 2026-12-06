'use client';

import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Right-hand rail on wide screens. Sticks under the header and never grows
 * past the viewport: sections collapse and long lists show a few items with
 * "Show more". If a reader expands everything, the rail scrolls on its own.
 */
export function SideRail({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <aside className={cn('hidden lg:block', className)}>
      <div className="no-scrollbar sticky top-20 max-h-[calc(100dvh-6rem)] space-y-3 overflow-y-auto overscroll-contain pb-4">
        {children}
      </div>
    </aside>
  );
}

/** A rail block whose header collapses and expands it. */
export function RailSection({
  title,
  badge,
  action,
  defaultOpen = true,
  children,
}: {
  title: string;
  badge?: ReactNode; // e.g. an AI mark next to the title
  action?: ReactNode; // e.g. a "Browse" link, shown while open
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();
  return (
    <section className="rounded-2xl border border-border bg-card">
      <div className="flex items-center gap-2 px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={bodyId}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
        >
          <ChevronDown
            className={cn(
              'h-4 w-4 shrink-0 text-muted-foreground transition-transform',
              !open && '-rotate-90',
            )}
          />
          <h2 className="truncate font-sans text-sm font-semibold tracking-normal">
            {title}
          </h2>
        </button>
        {badge}
        {open && action}
      </div>
      <div id={bodyId} hidden={!open} className="px-3.5 pb-3">
        {children}
      </div>
    </section>
  );
}

/** Shows the first `limit` items and a toggle for the rest. */
export function LimitedList<T>({
  items,
  limit,
  render,
  noun,
  as: Tag = 'ul',
  className,
}: {
  items: T[];
  limit: number;
  render: (item: T, index: number) => ReactNode;
  noun: string; // plural, e.g. "sessions"
  as?: 'ul' | 'div';
  className?: string;
}) {
  const [all, setAll] = useState(false);
  const hidden = items.length - limit;
  return (
    <>
      <Tag className={className}>
        {(all ? items : items.slice(0, limit)).map(render)}
      </Tag>
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setAll((a) => !a)}
          aria-expanded={all}
          className="mt-1.5 text-xs font-semibold text-cedar-700 hover:underline"
        >
          {all ? 'Show less' : `Show ${hidden} more ${noun}`}
        </button>
      )}
    </>
  );
}
