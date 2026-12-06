'use client';

import { useState } from 'react';
import { Clock, Sparkles } from 'lucide-react';
import { useSessionPrep } from '@/hooks/use-ai-tools';
import { timeAgo } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { AiMark, Mark } from '@/components/provenance';
import { ErrorPanel } from '@/components/state-panel';

/** Discussion questions and a reading plan for a club session, shared by members. */
export function SessionPrepDialog({
  workspaceId,
  sessionId,
  title,
}: {
  workspaceId: string;
  sessionId: string;
  title: string;
}) {
  const [open, setOpen] = useState(false);
  const { prep, error, isLoading } = useSessionPrep(
    workspaceId,
    open ? sessionId : null,
  );
  const total = prep?.readingGuide.reduce((n, r) => n + r.minutes, 0) ?? 0;

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className="rounded-full bg-card"
        onClick={() => setOpen(true)}
      >
        <Sparkles className="h-3.5 w-3.5" /> Prepare
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl sm:max-w-xl">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <AiMark />
            </div>
            <DialogTitle className="font-display text-xl">
              Prepare for “{title}”
            </DialogTitle>
            <DialogDescription>
              Generated once for the whole club, from the session’s paper.
            </DialogDescription>
          </DialogHeader>
          {error ? (
            <ErrorPanel error={error} />
          ) : isLoading || !prep ? (
            <div className="space-y-3">
              <Skeleton className="h-12" />
              <Skeleton className="h-32" />
            </div>
          ) : (
            <div className="space-y-6">
              <p className="text-[15px] leading-relaxed">{prep.overview}</p>
              <section className="space-y-2">
                <h3 className="font-sans text-sm font-semibold">
                  Questions to bring
                </h3>
                <ol className="list-decimal space-y-2 pl-5">
                  {prep.questions.map((q, i) => (
                    <li
                      key={i}
                      className="text-sm leading-relaxed text-gray-700"
                    >
                      {q.text}{' '}
                      {q.citation && (
                        <Mark tone="sea">§{q.citation.sectionNumber}</Mark>
                      )}
                    </li>
                  ))}
                </ol>
              </section>
              <section className="space-y-2">
                <h3 className="flex items-center justify-between font-sans text-sm font-semibold">
                  Reading plan
                  <span className="flex items-center gap-1 font-normal text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" /> about {total} min
                  </span>
                </h3>
                <ul className="divide-y divide-border rounded-xl border border-border">
                  {prep.readingGuide.map((r) => (
                    <li
                      key={r.section}
                      className="flex gap-3 px-3 py-2.5 text-sm"
                    >
                      <span className="w-12 shrink-0 tabular-nums text-muted-foreground">
                        {r.minutes} min
                      </span>
                      <span>
                        <span className="font-medium">{r.section}</span>
                        <span className="block text-muted-foreground">
                          {r.focus}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
              <p className="text-xs text-muted-foreground">
                Generated {timeAgo(prep.generatedAt)}.
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
