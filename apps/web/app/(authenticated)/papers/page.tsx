'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { Loader2, Search } from 'lucide-react';
import type { PaperFeedRequest } from '@repo/contracts';
import { usePaperSearch, useSemanticSearch, useTopics } from '@/hooks/use-feed';
import { useRecommendations } from '@/hooks/use-personal';
import { ApiError } from '@/lib/api';
import { topicName } from '@/lib/topics';
import { plural } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { PaperListItem } from '@/components/paper-list-item';
import { AiMark } from '@/components/provenance';
import { ErrorPanel, StatePanel } from '@/components/state-panel';

type Sort = NonNullable<PaperFeedRequest['sort']>;
const SORTS: { value: Sort; label: string }[] = [
  { value: 'new', label: 'Newest' },
  { value: 'discussed', label: 'Most discussed' },
  { value: 'cited', label: 'Most cited' },
];

const EXAMPLES = [
  'Arabic models that handle Lebanese dialect',
  'Water shortage in the Bekaa',
  'Cheaper solar panels that survive heat',
];

function Rail({
  topic,
  onTopic,
}: {
  topic?: string;
  onTopic: (t?: string) => void;
}) {
  const { topics } = useTopics();
  const { recommendations } = useRecommendations();
  return (
    <aside className="hidden lg:block">
      <div className="sticky top-24 space-y-8">
        <section aria-labelledby="topics">
          <h2 id="topics" className="mb-2 text-base">
            Topics
          </h2>
          <ul>
            <li>
              <button
                onClick={() => onTopic(undefined)}
                className={cn(
                  'flex w-full justify-between rounded-lg px-2 py-1.5 text-sm',
                  !topic
                    ? 'bg-muted font-semibold'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                All papers
              </button>
            </li>
            {topics?.map((t) => (
              <li key={t.slug}>
                <button
                  onClick={() => onTopic(t.slug)}
                  aria-pressed={topic === t.slug}
                  className={cn(
                    'flex w-full justify-between rounded-lg px-2 py-1.5 text-sm',
                    topic === t.slug
                      ? 'bg-muted font-semibold'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {topicName(t.slug)}
                  <span className="tabular-nums">{t.paperCount}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        {recommendations && recommendations.length > 0 && (
          <section aria-labelledby="for-you">
            <div className="mb-1 flex items-center justify-between">
              <h2 id="for-you" className="text-base">
                Suggested for you
              </h2>
              <AiMark>AI</AiMark>
            </div>
            <div className="divide-y divide-border">
              {recommendations.map((r) => (
                <PaperListItem
                  key={r.paper.id}
                  paper={r.paper}
                  reason={r.reason}
                  compact
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </aside>
  );
}

function Papers() {
  const router = useRouter();
  const params = useSearchParams();
  const sort = (params.get('sort') as Sort | null) ?? 'new';
  const topic = params.get('topic') ?? undefined;
  const q = params.get('q') ?? undefined;
  const [mode, setMode] = useState<'keyword' | 'ai'>('keyword');
  const [draft, setDraft] = useState(q ?? '');
  const { papers, error, isLoading } = usePaperSearch({ sort, topic, q });
  const semantic = useSemanticSearch();
  const showingAi = mode === 'ai' && semantic.results !== undefined;

  const setParam = (key: string, value: string | undefined) => {
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`/papers${next.size ? `?${next}` : ''}`, { scroll: false });
  };

  const runAi = async (query: string) => {
    setDraft(query);
    try {
      await semantic.search(query);
    } catch (e) {
      toast.error(
        e instanceof ApiError
          ? e.message
          : 'The search did not run. Try again.',
      );
    }
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'ai') void runAi(draft);
    else setParam('q', draft.trim() || undefined);
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0 space-y-6">
        <header className="space-y-2">
          <h1 className="text-3xl md:text-4xl">Papers</h1>
          <p className="max-w-2xl text-muted-foreground">
            Public papers by researchers in Lebanon and the work they discuss.
            Search by keyword, or describe what you need and let AI find it.
          </p>
        </header>

        <form onSubmit={onSubmit} className="space-y-3">
          <div
            className="flex w-fit rounded-full border border-border p-0.5"
            role="tablist"
            aria-label="Search type"
          >
            {(
              [
                ['keyword', 'Keyword'],
                ['ai', 'Describe it (AI)'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={mode === value}
                onClick={() => {
                  setMode(value);
                  semantic.clear();
                }}
                className={cn(
                  'rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors',
                  mode === value
                    ? 'bg-foreground text-background'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <label htmlFor="paper-q" className="sr-only">
              {mode === 'ai' ? 'Describe the papers you need' : 'Search papers'}
            </label>
            <input
              id="paper-q"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={
                mode === 'ai'
                  ? 'e.g. models that understand Lebanese Arabic on social media'
                  : 'Title, author or institution'
              }
              className="h-12 w-full rounded-2xl border border-border bg-card pr-28 pl-11 text-[15px] outline-none focus:border-cedar-500 focus:ring-4 focus:ring-cedar-500/15"
            />
            <button
              type="submit"
              disabled={semantic.isSearching}
              className="absolute top-1/2 right-1.5 inline-flex h-9 -translate-y-1/2 items-center gap-1.5 rounded-xl bg-foreground px-4 text-sm font-semibold text-background disabled:opacity-60"
            >
              {semantic.isSearching && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              Search
            </button>
          </div>
          {mode === 'ai' && !showingAi && (
            <div className="flex flex-wrap gap-2">
              {EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => runAi(ex)}
                  className="rounded-full border border-border px-3 py-1 text-[13px] text-muted-foreground hover:border-gray-400 hover:text-foreground"
                >
                  {ex}
                </button>
              ))}
            </div>
          )}
        </form>

        {showingAi ? (
          <section aria-label="AI search results">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
              <p className="text-sm">
                <span className="font-semibold">
                  {plural(semantic.results?.length ?? 0, 'paper')}
                </span>{' '}
                <span className="text-muted-foreground">
                  matching “{draft}” by meaning
                </span>
              </p>
              <button
                onClick={() => {
                  semantic.clear();
                  setDraft('');
                }}
                className="text-sm font-medium text-cedar-700 hover:underline"
              >
                Clear
              </button>
            </div>
            {semantic.results?.length ? (
              <div className="divide-y divide-border">
                {semantic.results.map((r) => (
                  <PaperListItem
                    key={r.paper.id}
                    paper={r.paper}
                    reason={r.reason}
                  />
                ))}
              </div>
            ) : (
              <StatePanel kind="no-results" title="Nothing close enough">
                Try describing the problem rather than the method, or switch to
                keyword search.
              </StatePanel>
            )}
          </section>
        ) : (
          <section aria-label="Papers">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
              <div className="no-scrollbar flex gap-1 overflow-x-auto lg:hidden">
                <TopicSelect
                  topic={topic}
                  onTopic={(t) => setParam('topic', t)}
                />
              </div>
              <p className="hidden text-sm text-muted-foreground lg:block">
                {topic ? topicName(topic) : 'All topics'}
                {q && ` · “${q}”`}
                {papers && ` · ${plural(papers.length, 'paper')}`}
              </p>
              <div className="flex gap-1">
                {SORTS.map((s) => (
                  <button
                    key={s.value}
                    onClick={() =>
                      setParam('sort', s.value === 'new' ? undefined : s.value)
                    }
                    aria-pressed={sort === s.value}
                    className={cn(
                      'rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors',
                      sort === s.value
                        ? 'bg-muted text-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
            {error ? (
              <ErrorPanel error={error} />
            ) : isLoading && !papers ? (
              <div className="space-y-4 pt-5">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-28 rounded-xl" />
                ))}
              </div>
            ) : papers?.length ? (
              <div className="divide-y divide-border">
                {papers.map((p) => (
                  <PaperListItem key={p.id} paper={p} />
                ))}
              </div>
            ) : (
              <StatePanel kind="no-results" title="No papers match">
                Try a broader keyword, or describe what you need with AI search.
              </StatePanel>
            )}
          </section>
        )}
      </div>
      <Rail topic={topic} onTopic={(t) => setParam('topic', t)} />
    </div>
  );
}

function TopicSelect({
  topic,
  onTopic,
}: {
  topic?: string;
  onTopic: (t?: string) => void;
}) {
  const { topics } = useTopics();
  return (
    <>
      <label htmlFor="topic-select" className="sr-only">
        Topic
      </label>
      <select
        id="topic-select"
        value={topic ?? ''}
        onChange={(e) => onTopic(e.target.value || undefined)}
        className="h-8 rounded-full border border-border bg-card px-3 text-[13px] font-medium"
      >
        <option value="">All topics</option>
        {topics?.map((t) => (
          <option key={t.slug} value={t.slug}>
            {topicName(t.slug)}
          </option>
        ))}
      </select>
    </>
  );
}

export default function PapersPage() {
  return (
    <Suspense>
      <Papers />
    </Suspense>
  );
}
