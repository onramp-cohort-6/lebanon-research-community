'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search } from 'lucide-react';
import type { PaperFeedRequest } from '@repo/contracts';
import { usePaperSearch, useTopics } from '@/hooks/use-feed';
import { plural } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PaperResults } from '@/components/paper-results';
import { LimitedList, RailSection, SideRail } from '@/components/side-rail';
import { StatePanel } from '@/components/state-panel';

// Without a sort the API puts the best match first when searching, else the
// newest, so the first button of each row leaves it out
type Sort = PaperFeedRequest['sort'];
const CITED = { value: 'cited', label: 'Most cited' } as const;
const BROWSE_SORTS = [{ value: undefined, label: 'Newest' }, CITED] as const;
const SEARCH_SORTS = [
  { value: undefined, label: 'Best match' },
  { value: 'new', label: 'Newest' },
  CITED,
] as const;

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
  const topic = params.get('topic') ?? undefined;
  const q = params.get('q')?.trim() || undefined;
  const sorts = q ? SEARCH_SORTS : BROWSE_SORTS;
  const sort: Sort = sorts.find((s) => s.value === params.get('sort'))?.value;
  const [draft, setDraft] = useState(q ?? '');
  const feed = usePaperSearch({ sort, topic, q });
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
            Published papers that clubs and labs in Lebanon are reading.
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
              maxLength={200}
              placeholder="Words from a title or an abstract"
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
              {feed.papers &&
                (feed.hasMore
                  ? ` · ${feed.papers.length}+ papers`
                  : ` · ${plural(feed.papers.length, 'paper')}`)}
            </p>
            <div className="flex gap-1">
              {sorts.map((s) => (
                <button
                  key={s.label}
                  onClick={() => setParam('sort', s.value)}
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
          <PaperResults
            feed={feed}
            empty={
              q || topic ? (
                <StatePanel kind="no-results" title="No papers match">
                  Try a broader keyword or another topic.
                </StatePanel>
              ) : (
                <StatePanel title="No papers yet">
                  A published paper appears here once a club or a lab adds it by
                  DOI or arXiv ID.
                </StatePanel>
              )
            }
          />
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
