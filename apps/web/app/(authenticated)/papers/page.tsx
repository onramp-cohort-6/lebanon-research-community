'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { PaperFeedRequest } from '@repo/contracts';
import { useUser } from '@/hooks/use-auth';
import { usePaperSearch, useTopics } from '@/hooks/use-feed';
import { plural } from '@/lib/format';
import { cn } from '@/lib/utils';
import { AddMyPaperDialog } from '@/components/add-my-paper-dialog';
import { PaperResults } from '@/components/paper-results';
import { FilterSelect, SearchFilterBar } from '@/components/search-filter-bar';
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
  const { user } = useUser();
  const router = useRouter();
  const params = useSearchParams();
  const topic = params.get('topic') ?? undefined;
  const q = params.get('q')?.trim() || undefined;
  const sorts = q ? SEARCH_SORTS : BROWSE_SORTS;
  const sort: Sort = sorts.find((s) => s.value === params.get('sort'))?.value;
  const [draft, setDraft] = useState(q ?? '');
  const feed = usePaperSearch({
    sort,
    topic,
    q,
    meaning: q && !sort ? 'true' : undefined,
  });
  const { topics } = useTopics();

  const setParam = (key: string, value: string | undefined) => {
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`/papers${next.size ? `?${next}` : ''}`, { scroll: false });
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0 space-y-4">
        <header className="space-y-1">
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-2xl">Papers</h1>
            {/* The check’s result shows on your own profile */}
            {user && (
              <AddMyPaperDialog
                onAdded={() => router.push(`/community/${user.id}`)}
              />
            )}
          </div>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Papers that researchers, clubs and labs in Lebanon write and read.
          </p>
        </header>

        <SearchFilterBar
          id="paper-q"
          label="Search papers"
          maxLength={200}
          placeholder="Title, author or idea"
          value={draft}
          onChange={setDraft}
          onSubmit={() => setParam('q', draft.trim() || undefined)}
          activeFilters={topic ? 1 : 0}
          onClearFilters={() => setParam('topic', undefined)}
        >
          <FilterSelect
            id="paper-topic"
            label="Topic"
            allLabel="All topics"
            options={(topics ?? []).map((t) => ({
              value: t.slug,
              label: t.name,
            }))}
            value={topic}
            onChange={(t) => setParam('topic', t)}
          />
        </SearchFilterBar>

        <section aria-label="Papers">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
            <p className="text-sm text-muted-foreground">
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
                  A paper appears here once its author, a club or a lab adds it
                  by DOI or arXiv ID.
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

export default function PapersPage() {
  return (
    <Suspense>
      <Papers />
    </Suspense>
  );
}
