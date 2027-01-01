'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Shield } from 'lucide-react';
import type {
  PaperReviewDecideRequest,
  PaperReviewListRequest,
  PaperReviewResponse,
} from '@repo/contracts';
import { useUser } from '@/hooks/use-auth';
import { usePaperReviews } from '@/hooks/use-paper-reviews';
import { ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { ShowMore } from '@/components/connection-person-row';
import { PageHeader } from '@/components/page-header';
import {
  AcceptPaperDialog,
  RefusePaperDialog,
} from '@/components/paper-review-dialogs';
import { PaperReviewCard } from '@/components/paper-review-card';
import { ErrorPanel, StatePanel } from '@/components/state-panel';
import { Skeleton } from '@/components/ui/skeleton';

const TABS: { value: PaperReviewListRequest['status']; label: string }[] = [
  { value: 'OPEN', label: 'Waiting' },
  { value: 'DECIDED', label: 'Decided' },
];

/** Their own paper, or the author it is about is theirs now. */
const isAbout = (item: PaperReviewResponse, userId?: string) =>
  item.submitter.id === userId ||
  item.paper.authors.some(
    (a) => a.position === item.suggestedPosition && a.account?.id === userId,
  );

export default function PaperReviewsPage() {
  const { user, isLoading: userLoading } = useUser();
  const isPlatformAdmin = user?.isPlatformAdmin === true;
  const [status, setStatus] =
    useState<PaperReviewListRequest['status']>('OPEN');
  const queue = usePaperReviews(status, { enabled: isPlatformAdmin });
  const [accepting, setAccepting] = useState<PaperReviewResponse | null>(null);
  const [refusing, setRefusing] = useState<PaperReviewResponse | null>(null);
  const [busy, setBusy] = useState(false);

  if (userLoading) return <Skeleton className="h-64 rounded-2xl" />;
  if (!isPlatformAdmin)
    return (
      <StatePanel kind="error" title="Platform admins only">
        Platform admins decide here on papers whose author is not clear.
      </StatePanel>
    );

  const close = () => {
    setAccepting(null);
    setRefusing(null);
  };

  const decide = async (
    item: PaperReviewResponse,
    body: PaperReviewDecideRequest,
  ) => {
    setBusy(true);
    try {
      await queue.decide(item.id, body);
      toast.success(
        body.decision === 'ACCEPT'
          ? `Accepted. The paper is on ${item.submitter.name}’s profile.`
          : `Refused. ${item.submitter.name} sees your reason.`,
      );
      close();
    } catch (e) {
      // Someone else decided, or the author changed hands (403: it is this
      // admin's now): show what is true now
      if (e instanceof ApiError && [403, 404, 409].includes(e.status)) {
        close();
        await queue.refresh();
      }
      toast.error(
        e instanceof ApiError
          ? e.message
          : 'The decision was not saved. Try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  const { items, error, isLoading, openCount } = queue;
  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={
          <span className="flex items-center gap-1.5">
            <Shield className="h-3.5 w-3.5" /> Platform admin
          </span>
        }
        title="Papers to review"
        description="These people say a paper is theirs, but the names do not clearly match. Decide within 3 days."
      />

      <div
        role="tablist"
        aria-label="Status"
        className="flex w-fit rounded-full border border-border p-0.5"
      >
        {TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={status === tab.value}
            onClick={() => setStatus(tab.value)}
            className={cn(
              'rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors',
              status === tab.value
                ? 'bg-foreground text-background'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {tab.label}
            {tab.value === 'OPEN' && openCount !== undefined && (
              <span className="ml-1.5 tabular-nums opacity-70">
                {openCount}
              </span>
            )}
          </button>
        ))}
      </div>

      {error && !items ? (
        <ErrorPanel error={error} />
      ) : isLoading ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-52 rounded-2xl" />
          ))}
        </div>
      ) : items?.length ? (
        <>
          <ul className="space-y-3">
            {items.map((item) => (
              <PaperReviewCard
                key={item.id}
                item={item}
                isOwn={isAbout(item, user?.id)}
                onAccept={() => setAccepting(item)}
                onRefuse={() => setRefusing(item)}
              />
            ))}
          </ul>
          <ShowMore
            shown={items.length}
            total={status === 'OPEN' ? openCount : undefined}
            hasMore={queue.hasMore}
            loading={queue.loadingMore}
            onClick={queue.showMore}
          />
        </>
      ) : (
        <StatePanel
          title={status === 'OPEN' ? 'Nothing waiting' : 'No decisions yet'}
        />
      )}

      <AcceptPaperDialog
        key={accepting?.id}
        item={accepting}
        busy={busy}
        onClose={close}
        onAccept={(body) => accepting && decide(accepting, body)}
      />
      <RefusePaperDialog
        key={`refuse-${refusing?.id}`}
        item={refusing}
        busy={busy}
        onClose={close}
        onRefuse={(reason) =>
          refusing && decide(refusing, { decision: 'REFUSE', reason })
        }
      />
    </div>
  );
}
