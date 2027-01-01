'use client';

import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { Clock3, Loader2, Trash2, X } from 'lucide-react';
import type { PaperSubmissionResponse } from '@repo/contracts';
import { useMySubmissions, useResearcherPapers } from '@/hooks/use-my-papers';
import { ApiError } from '@/lib/api';
import { AddMyPaperDialog } from '@/components/add-my-paper-dialog';
import { ShowMore } from '@/components/connection-person-row';
import { PaperListItem } from '@/components/paper-list-item';
import { Mark } from '@/components/provenance';
import { ErrorPanel, StatePanel } from '@/components/state-panel';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

/** A researcher's papers. On your own profile: add, follow and remove them. */
export function ResearcherPapers({ id, isMe }: { id: string; isMe: boolean }) {
  const list = useResearcherPapers(id);
  const { papers, total, error, isLoading, refresh } = list;
  const onChecked = useCallback(() => void refresh(), [refresh]);
  const mine = useMySubmissions(isMe, onChecked);
  const [busyId, setBusyId] = useState<string | null>(null);

  const run = async (key: string, action: () => Promise<void>) => {
    setBusyId(key);
    try {
      await action();
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'That did not work. Try again.',
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section aria-labelledby="papers" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="papers" className="text-xl">
          Papers
          {total ? (
            <span className="ml-2 font-sans text-sm font-normal text-gray-600 tabular-nums">
              {total}
            </span>
          ) : null}
        </h2>
        {isMe && <AddMyPaperDialog />}
      </div>

      {isMe && mine.error && !mine.submissions && (
        <p role="alert" className="flex items-center gap-2 text-sm">
          The papers you sent could not be loaded.
          <Button
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={mine.retry}
          >
            Try again
          </Button>
        </p>
      )}
      {isMe && !!mine.submissions?.length && (
        <ul className="space-y-2" aria-label="Papers not on your profile yet">
          {mine.submissions.map((s) => (
            <SubmissionRow
              key={s.id}
              submission={s}
              busy={busyId === s.id}
              onRemove={() => run(s.id, () => mine.remove(s.id))}
            />
          ))}
        </ul>
      )}

      {error && !papers ? (
        <ErrorPanel error={error} />
      ) : isLoading ? (
        <Skeleton className="h-28 rounded-2xl" />
      ) : papers?.length ? (
        <>
          <ul className="divide-y divide-border">
            {papers.map((paper) => (
              <li key={paper.id} className="flex items-start gap-1">
                <div className="min-w-0 flex-1">
                  <PaperListItem paper={paper} />
                </div>
                {isMe && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="mt-3 shrink-0 text-muted-foreground"
                    aria-label={`Remove “${paper.title}” from my profile`}
                    title="Remove from my profile"
                    disabled={busyId === paper.id}
                    onClick={() =>
                      run(paper.id, async () => {
                        await list.remove(paper.id);
                        toast.success(
                          'Removed from your profile. You can add it again.',
                        );
                      })
                    }
                  >
                    {busyId === paper.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                  </Button>
                )}
              </li>
            ))}
          </ul>
          <ShowMore
            shown={papers.length}
            total={total}
            hasMore={list.hasMore}
            loading={list.loadingMore}
            onClick={list.showMore}
          />
        </>
      ) : (
        <StatePanel title="No papers yet" />
      )}
    </section>
  );
}

const STATUS = {
  CHECKING: { icon: Loader2, tone: 'pending', label: 'Looking it up' },
  IN_REVIEW: {
    icon: Clock3,
    tone: 'pending',
    label: 'A platform admin is checking this',
  },
  REFUSED: { icon: X, tone: 'rejected', label: 'Not added' },
  ACCEPTED: { icon: Clock3, tone: 'pending', label: 'Added' }, // never listed
} as const;

function SubmissionRow({
  submission,
  busy,
  onRemove,
}: {
  submission: PaperSubmissionResponse;
  busy: boolean;
  onRemove: () => void;
}) {
  const { icon, tone, label } = STATUS[submission.status];
  return (
    <li className="flex items-start gap-3 rounded-2xl border border-border bg-card p-4">
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="font-medium break-words">{submission.paper.title}</p>
        <Mark tone={tone} icon={icon}>
          {label}
        </Mark>
        {submission.refusalReason && (
          <p className="text-sm text-error-dark">{submission.refusalReason}</p>
        )}
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="rounded-full"
        disabled={busy}
        onClick={onRemove}
      >
        {submission.status === 'REFUSED' ? 'Dismiss' : 'Cancel'}
      </Button>
    </li>
  );
}
