import Link from 'next/link';
import { ChevronLeft, ChevronRight, Users } from 'lucide-react';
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

/** Previous / next for a paged list; hidden when everything fits one page. */
export function Pager({
  page,
  pageSize,
  total,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <nav
      aria-label="Pages"
      className="flex items-center justify-between gap-2 pt-1 text-sm text-muted-foreground"
    >
      <span className="tabular-nums">
        Page {page} of {pages}
      </span>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          className="rounded-full bg-card"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          <ChevronLeft className="h-4 w-4" /> Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="rounded-full bg-card"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
        >
          Next <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </nav>
  );
}
