'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowUp, Loader2, RotateCw } from 'lucide-react';
import {
  askPaperRequestSchema,
  type AiMode,
  type AskPaperRequest,
  type AskPaperResponse,
  type Citation,
  type WorkspacePaperResponse,
} from '@repo/contracts';
import { useReadingMode, useAskPaper } from '@/hooks/use-paper-ai';
import { ApiError } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { CachedMark, CitationMark } from '@/components/provenance';
import { IndexStatus } from '@/components/index-status';

type Tab = AiMode | 'ASK';

const tabs: { value: Tab; label: string; hint: string }[] = [
  {
    value: 'SUMMARY',
    label: 'Summary',
    hint: 'Problem, method, results and why it matters.',
  },
  {
    value: 'PLAIN_ENGLISH',
    label: 'Plain English',
    hint: 'No jargon, plus what to know first.',
  },
  {
    value: 'TECHNICAL',
    label: 'Technical',
    hint: 'Setup, data, metrics, strengths and limits.',
  },
  {
    value: 'GAPS',
    label: 'Gaps',
    hint: 'Stated limitations and open questions.',
  },
  {
    value: 'ASK',
    label: 'Ask',
    hint: 'Answers cite passages from this paper.',
  },
];

function Answer({
  points,
  onCite,
}: {
  points: { text: string; citations: Citation[] }[];
  onCite: (c: Citation) => void;
}) {
  return (
    <ul className="space-y-2.5">
      {points.map((pt, i) => (
        <li key={i} className="text-[14.5px] leading-relaxed text-gray-800">
          {pt.text}{' '}
          <span className="inline-flex flex-wrap gap-1">
            {pt.citations.map((c) => (
              <CitationMark
                key={`${c.sectionNumber}-${c.paragraphId}`}
                citation={c}
                onSelect={onCite}
              />
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}

function ModeView({
  workspaceId,
  paperId,
  mode,
  onCite,
}: {
  workspaceId: string;
  paperId: string;
  mode: AiMode;
  onCite: (c: Citation) => void;
}) {
  const reading = useReadingMode(workspaceId, paperId, mode);
  if (reading.status === 'error') {
    // The paper not read yet (409) waits for indexing; every other failure
    // can be tried again
    return (
      <div className="space-y-3">
        <p
          role="alert"
          className="rounded-md bg-error-light p-3 text-sm text-error-dark"
        >
          {reading.error?.message}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={reading.retry}
        >
          <RotateCw className="h-3.5 w-3.5" /> Try again
        </Button>
      </div>
    );
  }
  if (reading.status === 'loading') {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Generating">
        <p className="flex items-center gap-2 text-xs text-cedar-800">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Reading the paper…
        </p>
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-14" />
        <Skeleton className="h-4 w-1/4" />
        <Skeleton className="h-20" />
      </div>
    );
  }
  return (
    <div className="space-y-5">
      {reading.status === 'done' && reading.generatedAt && (
        <div className="flex items-center gap-2 text-xs text-gray-500">
          {reading.cached && <CachedMark />}
          <span>Generated {formatDate(reading.generatedAt)}</span>
        </div>
      )}
      {reading.blocks.map((b) => (
        <section key={b.heading}>
          <h3 className="mb-2 font-sans text-[13px] font-semibold tracking-wide text-ink uppercase">
            {b.heading}
          </h3>
          <Answer points={b.points} onCite={onCite} />
        </section>
      ))}
      {reading.status === 'streaming' && (
        <p
          className="flex items-center gap-2 text-xs text-cedar-800"
          aria-live="polite"
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Writing…
        </p>
      )}
    </div>
  );
}

function AskView({
  workspaceId,
  paperId,
  onCite,
}: {
  workspaceId: string;
  paperId: string;
  onCite: (c: Citation) => void;
}) {
  const ask = useAskPaper(workspaceId, paperId);
  const [thread, setThread] = useState<{ q: string; a: AskPaperResponse }[]>(
    [],
  );
  const [limitMessage, setLimitMessage] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AskPaperRequest>({
    resolver: zodResolver(askPaperRequestSchema),
  });
  const remaining = thread.at(-1)?.a.remainingQuestions;

  const onSubmit = async (data: AskPaperRequest) => {
    setLimitMessage(null);
    try {
      const a = await ask(data);
      setThread((t) => [...t, { q: data.question, a }]);
      reset();
    } catch (e) {
      setLimitMessage(
        e instanceof ApiError
          ? e.message
          : 'The answer could not be generated. This attempt does not count toward your limit.',
      );
    }
  };

  return (
    <div className="space-y-4">
      {thread.length === 0 && !isSubmitting && (
        <div className="space-y-2">
          <p className="text-sm text-gray-600">Try one of these:</p>
          {[
            'Why does the model not need recurrence?',
            'What are the main limitations?',
          ].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onSubmit({ question: s })}
              className="block w-full rounded-md border border-border px-3 py-2 text-left text-sm text-gray-700 hover:border-cedar-700/40 hover:bg-cedar-50"
            >
              {s}
            </button>
          ))}
        </div>
      )}
      <ol className="space-y-5">
        {thread.map((turn, i) => (
          <li key={i} className="space-y-2">
            <p className="ml-auto w-fit max-w-[90%] rounded-lg rounded-br-sm bg-cedar-700 px-3 py-2 text-sm text-white">
              {turn.q}
            </p>
            <div className="rounded-lg rounded-bl-sm bg-gray-100 px-3 py-2.5">
              <Answer points={turn.a.answer} onCite={onCite} />
            </div>
          </li>
        ))}
        {isSubmitting && (
          <li className="flex items-center gap-2 text-xs text-cedar-800">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Finding relevant
            passages…
          </li>
        )}
      </ol>
      {limitMessage && (
        <p
          role="alert"
          className="rounded-md bg-warning-light p-3 text-sm text-gray-800"
        >
          {limitMessage}
        </p>
      )}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-1.5">
        <label htmlFor="ask" className="sr-only">
          Ask this paper
        </label>
        <div className="relative">
          <Textarea
            id="ask"
            rows={2}
            placeholder="Ask a question about this paper"
            className="resize-none pr-12 shadow-none"
            aria-invalid={!!errors.question}
            {...register('question')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSubmit(onSubmit)();
              }
            }}
          />
          <Button
            type="submit"
            size="icon"
            disabled={isSubmitting}
            className="absolute right-2 bottom-2 h-8 w-8"
            aria-label="Send question"
          >
            <ArrowUp className="h-4 w-4" />
          </Button>
        </div>
        <p className="flex justify-between text-xs text-gray-500">
          <span>
            {errors.question?.message ??
              'Enter to send, Shift+Enter for a new line'}
          </span>
          {remaining !== undefined && (
            <span className="tabular-nums">
              {remaining} of 20 left this hour
            </span>
          )}
        </p>
      </form>
    </div>
  );
}

export function AiPanel({
  workspaceId,
  paper,
  onCite,
}: {
  workspaceId: string;
  paper: WorkspacePaperResponse;
  onCite: (c: Citation) => void;
}) {
  const [tab, setTab] = useState<Tab>('SUMMARY');
  const ready = paper.index.status === 'INDEXED';
  const active = tabs.find((t) => t.value === tab);

  return (
    <section
      aria-labelledby="ai-title"
      className="overflow-hidden rounded-3xl border border-border bg-card"
    >
      <header className="border-b border-border bg-cedar-50/60 px-4 pt-4 pb-3">
        <h2
          id="ai-title"
          className="flex items-center gap-2 font-sans text-sm font-semibold text-ink"
        >
          AI reading help
        </h2>
        <p className="mt-1 flex items-start gap-1.5 text-xs leading-relaxed text-gray-600">
          Uses only this paper, inside {paper.workspace.name}. The AI provider
          reads the paper&apos;s text to write the answers.
        </p>
      </header>

      {!ready ? (
        <div className="space-y-2 p-4 text-sm text-gray-700">
          <IndexStatus index={paper.index} />
          <p>
            {paper.index.status === 'FAILED'
              ? 'AI help is unavailable until the paper is indexed. Retry indexing above.'
              : 'AI help opens as soon as indexing finishes. Keyword search already works.'}
          </p>
        </div>
      ) : (
        <>
          <div
            role="tablist"
            aria-label="AI mode"
            className="flex gap-1 overflow-x-auto border-b border-border px-3 pt-2 [scrollbar-width:none]"
          >
            {tabs.map((t) => (
              <button
                key={t.value}
                role="tab"
                aria-selected={tab === t.value}
                onClick={() => setTab(t.value)}
                className={cn(
                  '-mb-px shrink-0 border-b-2 px-2.5 pb-2 text-[13px] font-medium whitespace-nowrap transition-colors',
                  tab === t.value
                    ? 'border-cedar-700 text-cedar-800'
                    : 'border-transparent text-gray-600 hover:text-ink',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div
            role="tabpanel"
            className="max-h-none p-4 lg:max-h-[calc(100vh-17rem)] lg:overflow-y-auto"
          >
            <p className="mb-4 text-xs text-gray-500">{active?.hint}</p>
            {tab === 'ASK' ? (
              <AskView
                workspaceId={workspaceId}
                paperId={paper.id}
                onCite={onCite}
              />
            ) : (
              <ModeView
                key={`${paper.id}-${tab}`}
                workspaceId={workspaceId}
                paperId={paper.id}
                mode={tab}
                onCite={onCite}
              />
            )}
          </div>
        </>
      )}
    </section>
  );
}
