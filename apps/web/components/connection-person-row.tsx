import Link from 'next/link';
import { ChevronDown, Loader2, Users } from 'lucide-react';
import type { ConnectionPersonResponse } from '@repo/contracts';
import { plural } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { ResearcherAvatar } from '@/components/researcher-avatar';

/** One person in a connection list or the requests page (task-11). */
export function ConnectionPersonRow({
  person,
  meta,
  actions,
}: {
  person: ConnectionPersonResponse;
  meta?: React.ReactNode; // e.g. "Sent 3 days ago"
  actions?: React.ReactNode;
}) {
  const r = person.researcher;
  const place = [r.primaryAffiliation?.shortName, r.city]
    .filter(Boolean)
    .join(' · ');
  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <ResearcherAvatar name={r.name} />
        <div className="min-w-0 flex-1">
          <Link
            href={`/community/${r.id}`}
            className="font-semibold hover:underline"
          >
            {r.name}
          </Link>
          {r.headline && (
            <p className="truncate text-sm text-muted-foreground">
              {r.headline}
            </p>
          )}
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
            {place && <span>{place}</span>}
            {person.mutualConnectionCount > 0 && (
              <span className="flex items-center gap-1">
                <Users className="h-3 w-3" />
                {plural(person.mutualConnectionCount, 'mutual connection')}
              </span>
            )}
            {meta && <span>{meta}</span>}
          </p>
        </div>
      </div>
      {actions && (
        <div className="flex shrink-0 gap-2 sm:justify-end">{actions}</div>
      )}
    </li>
  );
}

/** Loads the next page of a list; hidden once everything is shown. */
export function ShowMore({
  shown,
  total,
  hasMore,
  loading,
  onClick,
}: {
  shown: number;
  total: number | undefined;
  hasMore: boolean;
  loading: boolean;
  onClick: () => void;
}) {
  if (!hasMore) return null;
  return (
    <div className="flex flex-col items-center gap-1.5 pt-1">
      <Button
        variant="outline"
        className="rounded-full bg-card"
        disabled={loading}
        onClick={onClick}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <ChevronDown className="h-4 w-4" />
        )}
        Show more
      </Button>
      {total !== undefined && (
        <span className="text-xs text-muted-foreground tabular-nums">
          Showing {shown} of {total}
        </span>
      )}
    </div>
  );
}
