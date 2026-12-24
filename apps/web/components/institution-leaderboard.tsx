'use client';

import { Trophy } from 'lucide-react';
import { useInstitutionLeaderboard } from '@/hooks/use-institution-leaderboard';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorPanel } from '@/components/state-panel';
import { cn } from '@/lib/utils';

export function InstitutionLeaderboard({
  selectedId,
  onSelect,
}: {
  selectedId: string | undefined;
  onSelect: (organizationId: string) => void;
}) {
  const { institutions, error, isLoading } = useInstitutionLeaderboard();

  return (
    <section
      aria-labelledby="top-institutions"
      className="rounded-3xl border border-border bg-card p-4"
    >
      <h2
        id="top-institutions"
        className="flex items-center gap-2 font-display text-[17px] font-semibold text-ink"
      >
        <Trophy className="h-4 w-4 text-cedar-700" />
        Top institutions
      </h2>
      {error ? (
        <ErrorPanel error={error} />
      ) : isLoading ? (
        <div className="mt-3 space-y-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-9 rounded-lg" />
          ))}
        </div>
      ) : institutions?.length ? (
        <ol className="mt-3 space-y-1">
          {institutions.map((i) => (
            <li key={i.id}>
              <button
                type="button"
                aria-pressed={selectedId === i.id}
                onClick={() => onSelect(i.id)}
                className={cn(
                  'flex w-full items-baseline gap-3 rounded-lg px-2 py-2 text-left text-sm transition-colors hover:bg-gray-100',
                  selectedId === i.id && 'bg-gray-100',
                )}
              >
                <span className="w-6 shrink-0 font-semibold text-gray-500">
                  {i.rank}
                </span>
                <span className="min-w-0 flex-1 font-medium text-ink">
                  {i.name}
                </span>
                <span className="text-right text-xs text-gray-600">
                  {i.verifiedCount} verified in the last 12 months
                </span>
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-3 text-sm text-gray-600">
          No verified achievements in the last 12 months yet.
        </p>
      )}
    </section>
  );
}
