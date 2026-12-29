'use client';

import type { usePaperSearch } from '@/hooks/use-feed';
import { Skeleton } from '@/components/ui/skeleton';
import { ShowMore } from '@/components/connection-person-row';
import { PaperListItem } from '@/components/paper-list-item';
import { ErrorPanel } from '@/components/state-panel';

/** The papers a search or a filter found, growing with "Show more". */
export function PaperResults({
  feed,
  empty,
}: {
  feed: ReturnType<typeof usePaperSearch>;
  empty: React.ReactNode;
}) {
  const { papers, error, isLoading, hasMore, loadingMore, showMore, retry } =
    feed;
  if (error && !papers?.length) return <ErrorPanel error={error} />;
  if (isLoading || !papers) {
    return (
      <div className="space-y-4 pt-5">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
    );
  }
  // A page can be empty while more follow: papers that just left the catalog
  if (!papers.length && !hasMore) return empty;
  return (
    <div className="space-y-3">
      <div className="divide-y divide-border">
        {papers.map((p) => (
          <PaperListItem key={p.id} paper={p} />
        ))}
      </div>
      <ShowMore
        shown={papers.length}
        total={undefined}
        hasMore={hasMore}
        loading={loadingMore}
        onClick={showMore}
      />
      {error && (
        <p role="alert" className="text-center text-sm text-error">
          More papers could not load.{' '}
          <button type="button" className="underline" onClick={retry}>
            Try again
          </button>
        </p>
      )}
    </div>
  );
}
