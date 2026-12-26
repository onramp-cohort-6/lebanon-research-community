'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search } from 'lucide-react';
import type { PaperFeedRequest } from '@repo/contracts';
import { usePaperSearch, useTopics } from '@/hooks/use-feed';
import { plural } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { PaperListItem } from '@/components/paper-list-item';
import { LimitedList, RailSection, SideRail } from '@/components/side-rail';
import { ErrorPanel, StatePanel } from '@/components/state-panel';

type Sort = NonNullable<PaperFeedRequest['sort']>;
const SORTS: { value: Sort; label: string }[] = [
  { value: 'new', label: 'Newest' },
  { value: 'cited', label: 'Most cited' },
];

function Rail({
  topic,
  onTopic,
}: {
  topic?: string;
  onTopic: (t?: string) => void;
}) {
  const { topics } = useTopics();
  const item = (active: boolean) =>
    cn(
      'flex w-full justify-between rounded-lg px-2 py-1 text-[13px]',
      active
        ? 'bg-muted font-semibold'
        : 'text-muted-foreground hover:text-foreground',
    );
  // Keep the chosen topic visible even when the list is collapsed
  const ordered = [
    ...(topics?.filter((t) => t.slug === topic) ?? []),
    ...(topics?.filter((t) => t.slug !== topic) ?? []),
  ];
  return (
    <SideRail>
      <RailSection title="Topics">
        <button onClick={() => onTopic(undefined)} className={item(!topic)}>
          All papers
        </button>
        <LimitedList
          items={ordered}
          limit={6}
          noun="topics"
          render={(t) => (
            <li key={t.slug}>
              <button
                onClick={() => onTopic(t.slug)}
                aria-pressed={topic === t.slug}
                className={item(topic === t.slug)}
              >
                {t.name}
                <span className="tabular-nums">{t.paperCount}</span>
              </button>
            </li>
          )}
        />
      </RailSection>
    </SideRail>
  );
}

function Papers() {
  const router = useRouter();
  const params = useSearchParams();
  const sort = (params.get('sort') as Sort | null) ?? 'new';
  const topic = params.get('topic') ?? undefined;
  const q = params.get('q') ?? undefined;
  const [draft, setDraft] = useState(q ?? '');
  const { papers, error, isLoading } = usePaperSearch({ sort, topic, q });
  const { topics } = useTopics();

  const setParam = (key: string, value: string | undefined) => {
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`/papers${next.size ? `?${next}` : ''}`, { scroll: false });
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setParam('q', draft.trim() || undefined);
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0 space-y-4">
        <header className="space-y-1">
          <h1 className="text-2xl">Papers</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Public papers by researchers in Lebanon and the work they discuss.
          </p>
        </header>

        <form onSubmit={onSubmit} className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <label htmlFor="paper-q" className="sr-only">
              Search papers
            </label>
            <input
              id="paper-q"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Title, author or institution"
              className="h-10 w-full rounded-xl border border-border bg-card pr-28 pl-11 text-[15px] outline-none focus:border-cedar-500 focus:ring-4 focus:ring-cedar-500/15"
            />
            <button
              type="submit"
              className="absolute top-1/2 right-1.5 inline-flex h-8 -translate-y-1/2 items-center gap-1.5 rounded-xl bg-foreground px-4 text-sm font-semibold text-background"
            >
              Search
            </button>
          </div>
        </form>

        <section aria-label="Papers">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
            <div className="no-scrollbar flex gap-1 overflow-x-auto lg:hidden">
              <TopicSelect
                topic={topic}
                onTopic={(t) => setParam('topic', t)}
              />
            </div>
            <p className="hidden text-sm text-muted-foreground lg:block">
              {topic
                ? (topics?.find((t) => t.slug === topic)?.name ?? 'Research')
                : 'All topics'}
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
              Try a broader keyword or another topic.
            </StatePanel>
          )}
        </section>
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
            {t.name}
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
