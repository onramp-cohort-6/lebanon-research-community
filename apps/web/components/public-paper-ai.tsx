'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { AiMode, PaperDetailResponse } from '@repo/contracts';
import { usePublicPaperAi } from '@/hooks/use-personal';
import { timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { AiMark, CitationMark } from '@/components/provenance';
import { ErrorPanel } from '@/components/state-panel';

const MODES: { value: AiMode; label: string; hint: string }[] = [
  { value: 'SUMMARY', label: 'Summary', hint: 'Problem, method, results' },
  {
    value: 'PLAIN_ENGLISH',
    label: 'Plain English',
    hint: 'For someone outside the field',
  },
  {
    value: 'TECHNICAL',
    label: 'Technical',
    hint: 'Methods and evaluation in detail',
  },
  {
    value: 'GAPS',
    label: 'Gaps & limits',
    hint: 'What the paper does not show',
  },
];

/**
 * AI reading help on the public paper page: four cached explanations, each
 * point cited to a section. Asking free-form questions happens in a
 * workspace, where questions and answers stay private.
 */
export function PublicPaperAi({ paper }: { paper: PaperDetailResponse }) {
  const [mode, setMode] = useState<AiMode>('SUMMARY');
  const { summary, error, isLoading } = usePublicPaperAi(paper.id, mode);
  const copy = paper.workspaceCopies[0];

  return (
    <section
      aria-labelledby="ai-help"
      className="space-y-4 rounded-2xl border border-border bg-card p-5 md:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="ai-help" className="text-xl">
          Read it with AI
        </h2>
        <AiMark />
      </div>

      <div
        role="tablist"
        aria-label="Explanation style"
        className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1"
      >
        {MODES.map((m) => (
          <button
            key={m.value}
            role="tab"
            aria-selected={mode === m.value}
            title={m.hint}
            onClick={() => setMode(m.value)}
            className={cn(
              'shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors',
              mode === m.value
                ? 'bg-foreground text-background'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {m.label}
          </button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        {MODES.find((m) => m.value === mode)?.hint}
      </p>

      {error ? (
        <ErrorPanel error={error} />
      ) : isLoading || !summary ? (
        <div className="space-y-3">
          <Skeleton className="h-5 w-1/3" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : (
        <div className="space-y-5">
          {summary.blocks.map((block) => (
            <div key={block.heading} className="space-y-2">
              <h3 className="font-sans text-sm font-semibold">
                {block.heading}
              </h3>
              <ul className="space-y-2">
                {block.points.map((pt, i) => (
                  <li
                    key={i}
                    className="text-[15px] leading-relaxed text-gray-700"
                  >
                    {pt.text}{' '}
                    {pt.citations.map((c) => (
                      <CitationMark
                        key={`${c.sectionNumber}-${c.paragraphId}`}
                        citation={c}
                      />
                    ))}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="text-xs text-muted-foreground">
            Generated {timeAgo(summary.generatedAt)} from the paper’s text.
            Check the cited section before relying on it.
          </p>
        </div>
      )}

      <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Have a specific question? Ask it in a workspace; the answer cites the
          exact passage and stays private.
        </p>
        <Link
          href={
            copy
              ? `/w/${copy.workspaceSlug}/papers/${copy.workspacePaperId}`
              : '/library?tab=workspaces'
          }
          className="shrink-0 rounded-full bg-foreground px-4 py-2 text-center text-sm font-semibold text-background hover:opacity-90"
        >
          {copy ? `Ask in ${copy.workspaceName}` : 'Add to a workspace to ask'}
        </Link>
      </div>
    </section>
  );
}
