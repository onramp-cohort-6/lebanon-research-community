'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Loader2, Send, Sparkles } from 'lucide-react';
import type { LibraryAskResponse } from '@repo/contracts';
import { useAiUsage, useLibraryAsk } from '@/hooks/use-ai-tools';
import { plural } from '@/lib/format';
import { Progress } from '@/components/ui/progress';
import { AiMark, Mark } from '@/components/provenance';
import { toastAiError } from './ai-error';

const EXAMPLES = [
  'Why does attention beat recurrence on long sentences?',
  'How should we tokenise Lebanese Arabic?',
];

const featureLabel: Record<string, string> = {
  PAPER_QUESTION: 'Questions on one paper',
  LIBRARY_QUESTION: 'Questions on the library',
  PAPER_SUMMARY: 'Summaries',
  SESSION_PREP: 'Session prep',
  SEMANTIC_SEARCH: 'Searches by meaning',
  PAPER_INDEX: 'Reading new papers',
};

function UsageMeter({ workspaceId }: { workspaceId: string }) {
  const { usage } = useAiUsage(workspaceId);
  if (!usage) return null;
  // A club's quota can be 0 (AI turned off)
  const pct = usage.limit
    ? Math.min(Math.round((usage.used / usage.limit) * 100), 100)
    : 100;
  return (
    <section
      aria-labelledby="usage"
      className="rounded-2xl border border-border bg-card p-4"
    >
      <h3 id="usage" className="mb-1 font-sans text-sm font-semibold">
        AI use this month
      </h3>
      <p className="mb-2 text-sm text-muted-foreground">
        {usage.used} of {usage.limit} requests · resets{' '}
        {new Date(usage.periodEnd).toLocaleDateString([], {
          day: 'numeric',
          month: 'short',
        })}
      </p>
      <Progress
        value={pct}
        aria-label={`${pct}% of the monthly AI quota used`}
      />
      <ul className="mt-3 space-y-1 text-sm">
        {usage.byFeature.map((f) => (
          <li key={f.feature} className="flex justify-between">
            <span className="text-muted-foreground">
              {featureLabel[f.feature] ?? f.feature}
            </span>
            <span className="tabular-nums">{f.count}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

type Turn = { question: string; response: LibraryAskResponse };

/** Ask one question across every indexed paper in the club; answers cite paper and section. */
export function LibraryAsk({
  workspaceId,
  workspaceSlug,
}: {
  workspaceId: string;
  workspaceSlug: string;
}) {
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const { run, isRunning } = useLibraryAsk(workspaceId);
  const { refresh } = useAiUsage(workspaceId);

  const ask = async (q: string) => {
    if (q.trim().length < 3) return;
    try {
      const response = await run({ question: q });
      setTurns((t) => [...t, { question: q, response }]);
      setQuestion('');
      void refresh();
    } catch (e) {
      toastAiError(e);
    }
  };

  const last = turns.at(-1)?.response;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="space-y-4">
        <div className="rounded-2xl border border-border bg-card p-4">
          <h2 className="flex items-center gap-2 text-lg">
            <Sparkles className="h-4 w-4 text-cedar-700" /> Ask the library
          </h2>
          <p className="text-sm text-muted-foreground">
            One question across every indexed paper in this club. Answers come
            only from those papers, with the passage cited. Questions stay
            inside the club.
          </p>
        </div>

        {turns.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => ask(ex)}
                className="rounded-full border border-border px-3 py-1 text-[13px] text-muted-foreground hover:border-gray-400 hover:text-foreground"
              >
                {ex}
              </button>
            ))}
          </div>
        )}

        <ol className="space-y-4">
          {turns.map((t, i) => (
            <li key={i} className="space-y-2">
              <p className="ml-auto w-fit max-w-[85%] rounded-2xl bg-foreground px-4 py-2 text-sm text-background">
                {t.question}
              </p>
              <div className="space-y-2 rounded-2xl border border-border bg-card p-4">
                <div className="flex items-center gap-2">
                  <AiMark />
                  {!t.response.grounded && (
                    <Mark tone="neutral">No source found</Mark>
                  )}
                </div>
                {t.response.answer.map((a, j) => (
                  <p
                    key={j}
                    className="text-[15px] leading-relaxed text-gray-700"
                  >
                    {a.text}{' '}
                    {a.citations.map((c) => (
                      <Link
                        key={`${c.paperId}-${c.sectionNumber}`}
                        href={`/w/${workspaceSlug}/papers/${c.paperId}`}
                        className="provenance border-cedar-700/25 bg-cedar-50 text-cedar-800 hover:bg-cedar-100"
                        title={c.paperTitle}
                      >
                        {c.paperTitle.split(':')[0]} §{c.sectionNumber}
                      </Link>
                    ))}
                  </p>
                ))}
              </div>
            </li>
          ))}
        </ol>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void ask(question);
          }}
          className="relative"
        >
          <label htmlFor="library-q" className="sr-only">
            Ask the library
          </label>
          <input
            id="library-q"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about the papers in this club"
            className="h-10 w-full rounded-xl border border-border bg-card pr-14 pl-4 text-[15px] outline-none focus:border-cedar-500 focus:ring-4 focus:ring-cedar-500/15"
          />
          <button
            type="submit"
            disabled={isRunning}
            aria-label="Ask"
            className="absolute top-1/2 right-1.5 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl bg-foreground text-background disabled:opacity-60"
          >
            {isRunning ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </button>
        </form>
        {last && (
          <p className="text-xs text-muted-foreground">
            {plural(last.remainingQuestions, 'question')} left this hour.
          </p>
        )}
      </div>
      <aside>
        <UsageMeter workspaceId={workspaceId} />
      </aside>
    </div>
  );
}
