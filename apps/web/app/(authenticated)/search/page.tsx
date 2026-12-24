'use client';

import Link from 'next/link';
import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { usePaperSearch } from '@/hooks/use-feed';
import { usePosts } from '@/hooks/use-posts';
import { useResearchers } from '@/hooks/use-researchers';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { PaperListItem } from '@/components/paper-list-item';
import { PostCard } from '@/components/post-card';
import { ResearcherAvatar } from '@/components/researcher-avatar';
import { ErrorPanel, StatePanel } from '@/components/state-panel';
import { ShowMore } from '@/components/connection-person-row';

const TABS = ['papers', 'posts', 'people'] as const;
type Tab = (typeof TABS)[number];

function Results() {
  const router = useRouter();
  const params = useSearchParams();
  const q = params.get('q')?.trim() ?? '';
  const raw = params.get('tab');
  const tab: Tab = raw === 'posts' || raw === 'people' ? raw : 'papers';
  const papers = usePaperSearch({ q }, q.length > 0);
  const posts = usePosts({ q });
  const people = useResearchers({ q }, q.length > 0);

  const counts: Record<Tab, number | undefined> = {
    papers: papers.papers?.length,
    posts: q ? posts.posts?.length : undefined,
    people: q ? people.total : undefined,
  };

  if (!q) {
    return (
      <StatePanel kind="no-results" title="Search CedarScholar">
        Type in the search box at the top to find papers, posts and researchers.
      </StatePanel>
    );
  }

  const loading = <Skeleton className="mt-5 h-40 rounded-2xl" />;
  const empty = (what: string) => (
    <p className="py-10 text-center text-sm text-muted-foreground">
      No {what} match “{q}”. Try fewer or different words.
    </p>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl">
        Results for <span className="text-muted-foreground">“{q}”</span>
      </h1>
      <div
        role="tablist"
        aria-label="Result type"
        className="flex gap-6 border-b border-border"
      >
        {TABS.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() =>
              router.replace(`/search?q=${encodeURIComponent(q)}&tab=${t}`, {
                scroll: false,
              })
            }
            className={cn(
              '-mb-px border-b-2 pb-2.5 text-sm font-semibold capitalize transition-colors',
              tab === t
                ? 'border-foreground text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {t}
            {counts[t] !== undefined && (
              <span className="ml-1.5 font-normal text-muted-foreground">
                {counts[t]}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === 'papers' &&
        (papers.error && !papers.papers ? (
          <ErrorPanel error={papers.error} />
        ) : papers.isLoading && !papers.papers ? (
          loading
        ) : papers.papers?.length ? (
          <div className="divide-y divide-border">
            {papers.papers.map((p) => (
              <PaperListItem key={p.id} paper={p} />
            ))}
          </div>
        ) : (
          <div className="space-y-2 text-center">
            {empty('papers')}
            <Link
              href="/papers"
              className="text-sm font-medium text-cedar-700 hover:underline"
            >
              Try describing it with AI search
            </Link>
          </div>
        ))}

      {tab === 'posts' &&
        (posts.error && !posts.posts ? (
          <ErrorPanel error={posts.error} />
        ) : posts.isLoading && !posts.posts ? (
          loading
        ) : posts.posts?.length ? (
          <div className="space-y-4">
            {posts.posts.map((p) => (
              <PostCard key={p.id} post={p} />
            ))}
          </div>
        ) : (
          empty('posts')
        ))}

      {tab === 'people' &&
        (people.error && !people.researchers?.length ? (
          <ErrorPanel error={people.error} />
        ) : people.isLoading && !people.researchers ? (
          loading
        ) : people.researchers?.length ? (
          <div className="space-y-3">
            <ul className="divide-y divide-border">
              {people.researchers.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`/community/${r.id}`}
                    className="flex items-center gap-3 py-3 hover:opacity-80"
                  >
                    <ResearcherAvatar name={r.name} />
                    <span className="min-w-0">
                      <span className="block font-semibold">{r.name}</span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {r.headline}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <ShowMore
              shown={people.researchers.length}
              total={people.total}
              hasMore={people.hasMore}
              loading={people.loadingMore}
              onClick={people.showMore}
            />
            {people.error && (
              <p role="alert" className="text-center text-sm text-error">
                More researchers could not load.{' '}
                <button
                  type="button"
                  className="underline"
                  onClick={people.retry}
                >
                  Try again
                </button>
              </p>
            )}
          </div>
        ) : (
          empty('researchers')
        ))}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense>
      <Results />
    </Suspense>
  );
}
