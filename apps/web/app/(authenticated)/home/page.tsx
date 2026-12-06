'use client';

import Link from 'next/link';
import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  postCategorySchema,
  type PostCategory,
  type PostFeedRequest,
} from '@repo/contracts';
import { usePosts } from '@/hooks/use-posts';
import { useSessions } from '@/hooks/use-sessions';
import { useDigest, useRecommendations } from '@/hooks/use-personal';
import { categoryLabel, formatSessionTime, timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { PostCard } from '@/components/post-card';
import { PostComposer } from '@/components/post-composer';
import { PaperListItem } from '@/components/paper-list-item';
import { AiMark } from '@/components/provenance';
import { ErrorPanel, StatePanel } from '@/components/state-panel';

const SCOPES = [
  { value: undefined, label: 'Everyone' },
  { value: 'WORKSPACE', label: 'My clubs' },
] as const;

function Digest() {
  const { digest, isLoading } = useDigest();
  if (isLoading) return <Skeleton className="h-48 rounded-2xl" />;
  if (!digest) return null;
  return (
    <section
      aria-labelledby="digest"
      className="rounded-2xl border border-border bg-card p-4"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="digest" className="text-base">
          Your week in brief
        </h2>
        <AiMark>AI digest</AiMark>
      </div>
      <ul className="space-y-3">
        {digest.points.map((pt, i) => (
          <li key={i} className="text-sm leading-relaxed text-gray-700">
            {pt.text}{' '}
            {pt.postIds.map((pid, j) => (
              <Link
                key={pid}
                href={`/posts/${pid}`}
                className="font-medium text-cedar-700 hover:underline"
              >
                [{j + 1}]
              </Link>
            ))}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">
        From {digest.basedOnPostCount} posts in your topics and clubs ·{' '}
        {timeAgo(digest.generatedAt)}
      </p>
    </section>
  );
}

function Suggested() {
  const { recommendations } = useRecommendations();
  if (!recommendations?.length) return null;
  return (
    <section aria-labelledby="suggested">
      <div className="mb-1 flex items-baseline justify-between">
        <h2 id="suggested" className="text-base">
          Papers for you
        </h2>
        <Link
          href="/papers"
          className="text-sm font-medium text-cedar-700 hover:underline"
        >
          Browse
        </Link>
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
  );
}

function Rail() {
  const { sessions } = useSessions();
  return (
    <aside className="hidden lg:block">
      <div className="sticky top-24 space-y-8">
        <Digest />
        <section aria-labelledby="coming-up">
          <h2 id="coming-up" className="mb-3 text-base">
            Coming up in your clubs
          </h2>
          {sessions === undefined ? (
            <Skeleton className="h-24 rounded-2xl" />
          ) : sessions.length ? (
            <ul className="divide-y divide-border border-y border-border">
              {sessions.slice(0, 3).map((s) => {
                const t = formatSessionTime(s.startsAt);
                return (
                  <li key={s.id}>
                    <Link
                      href={`/w/${s.workspace.slug}`}
                      className="flex gap-3 py-3 hover:opacity-80"
                    >
                      <span className="w-10 shrink-0 text-center">
                        <span className="block font-display text-lg leading-none font-bold">
                          {t.day}
                        </span>
                        <span className="text-[10px] text-muted-foreground uppercase">
                          {t.month}
                        </span>
                      </span>
                      <span className="min-w-0">
                        <span className="line-clamp-2 text-sm leading-snug font-medium">
                          {s.title}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {s.workspace.name}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              Nothing scheduled yet.
            </p>
          )}
        </section>

        <Suggested />
      </div>
    </aside>
  );
}

function Feed() {
  const router = useRouter();
  const params = useSearchParams();
  const sort = params.get('sort') === 'top' ? 'top' : 'latest';
  const category = (params.get('category') as PostCategory | null) ?? undefined;
  const visibility =
    params.get('visibility') === 'WORKSPACE' ? 'WORKSPACE' : undefined;
  const q = params.get('q') ?? undefined;
  const query: PostFeedRequest = { sort, category, visibility, q };
  const { posts, error, isLoading } = usePosts(query);

  const setParam = (key: string, value: string | undefined) => {
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`/home${next.size ? `?${next}` : ''}`, { scroll: false });
  };

  const chip = (active: boolean) =>
    cn(
      'shrink-0 rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors',
      active
        ? 'bg-foreground text-background'
        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
    );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="mx-auto w-full max-w-2xl space-y-5">
        <header className="flex items-end justify-between gap-4">
          <h1 className="text-3xl md:text-4xl">Feed</h1>
          <div
            role="tablist"
            aria-label="Whose posts"
            className="flex rounded-full border border-border p-0.5"
          >
            {SCOPES.map((s) => (
              <button
                key={s.label}
                role="tab"
                aria-selected={visibility === s.value}
                onClick={() => setParam('visibility', s.value)}
                className={cn(
                  'rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors',
                  visibility === s.value
                    ? 'bg-foreground text-background'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        </header>

        <PostComposer />

        <div className="flex items-center gap-3">
          <div
            className="no-scrollbar flex flex-1 gap-1 overflow-x-auto"
            aria-label="Filter by type"
          >
            <button
              onClick={() => setParam('category', undefined)}
              aria-pressed={!category}
              className={chip(!category)}
            >
              All
            </button>
            {postCategorySchema.options.map((c) => (
              <button
                key={c}
                onClick={() =>
                  setParam('category', category === c ? undefined : c)
                }
                aria-pressed={category === c}
                className={chip(category === c)}
              >
                {categoryLabel[c]}
              </button>
            ))}
          </div>
          <label htmlFor="feed-sort" className="sr-only">
            Sort posts
          </label>
          <select
            id="feed-sort"
            value={sort}
            onChange={(e) =>
              setParam('sort', e.target.value === 'top' ? 'top' : undefined)
            }
            className="h-8 shrink-0 rounded-full border border-border bg-card px-3 text-[13px] font-medium"
          >
            <option value="latest">Latest</option>
            <option value="top">Top</option>
          </select>
        </div>

        {q && (
          <p className="text-sm text-muted-foreground">
            Posts matching{' '}
            <span className="font-semibold text-foreground">“{q}”</span>{' '}
            <button
              onClick={() => setParam('q', undefined)}
              className="font-medium text-cedar-700 hover:underline"
            >
              Clear
            </button>
          </p>
        )}

        {error ? (
          <ErrorPanel error={error} />
        ) : isLoading && !posts ? (
          <div className="space-y-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-44 rounded-2xl" />
            ))}
          </div>
        ) : !posts?.length ? (
          <StatePanel
            kind="no-results"
            title="No posts match these filters"
            action={
              <button
                onClick={() => router.replace('/home')}
                className="rounded-full bg-foreground px-4 py-2 text-sm font-semibold text-background"
              >
                Show all posts
              </button>
            }
          >
            Try another type, or switch to Everyone.
          </StatePanel>
        ) : (
          <div className="space-y-4">
            {posts.map((p) => (
              <PostCard key={p.id} post={p} />
            ))}
          </div>
        )}
      </div>
      <Rail />
    </div>
  );
}

export default function FeedPage() {
  return (
    <Suspense>
      <Feed />
    </Suspense>
  );
}
