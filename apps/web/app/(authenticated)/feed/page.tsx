'use client';

import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { X } from 'lucide-react';
import { postCategorySchema, type PostFeedRequest } from '@repo/contracts';
import { useInstitutions } from '@/hooks/use-institutions';
import { useFeed } from '@/hooks/use-posts';
import { useResearcher } from '@/hooks/use-researchers';
import { useMyWorkspaces } from '@/hooks/use-workspaces';
import { postCategoryLabel } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ComingUp, RecentlyVerified } from '@/components/community-rail';
import { ShowMore } from '@/components/connection-person-row';
import { PostCard } from '@/components/post-card';
import { PostComposer } from '@/components/post-composer';
import { FilterMenu, FilterSelect } from '@/components/search-filter-bar';
import { SideRail } from '@/components/side-rail';
import { ErrorPanel, StatePanel } from '@/components/state-panel';

const SCOPES = [
  { value: undefined, label: 'Everyone' },
  { value: 'WORKSPACE', label: 'My clubs' },
] as const;
const SINCE = [
  { value: 'day', label: 'Last day' },
  { value: 'week', label: 'Last 7 days' },
  { value: 'month', label: 'Last 30 days' },
] as const;

// The filters live in the address, so Back and a shared link keep them
type Filter =
  'category' | 'visibility' | 'club' | 'institution' | 'since' | 'author';

/** "Posts by <name>": set from a profile, and removed here. */
function AuthorChip({ id, onRemove }: { id: string; onRemove: () => void }) {
  const { researcher } = useResearcher(id);
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted py-1 pr-1 pl-3 text-sm">
      Posts by {researcher?.name ?? 'one person'}
      <Button
        variant="ghost"
        size="sm"
        className="h-6 w-6 rounded-full p-0"
        aria-label="Show everyone’s posts"
        onClick={onRemove}
      >
        <X className="h-3.5 w-3.5" />
      </Button>
    </span>
  );
}

function PostList({
  filters,
  onShowAll,
}: {
  filters: Omit<PostFeedRequest, 'cursor'>;
  onShowAll: () => void;
}) {
  const { posts, error, hasMore, loadingMore, showMore, retry } =
    useFeed(filters);
  if (error && !posts?.length) return <ErrorPanel error={error} />;
  if (!posts) {
    return (
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-36 rounded-2xl" />
        ))}
      </div>
    );
  }
  if (!posts.length) {
    return Object.values(filters).some(Boolean) ? (
      <StatePanel
        kind="no-results"
        title="No posts match these filters"
        action={
          <Button size="sm" className="rounded-full" onClick={onShowAll}>
            Show all posts
          </Button>
        }
      >
        Try another type, or switch to Everyone.
      </StatePanel>
    ) : (
      <StatePanel title="No posts yet">Write the first one above.</StatePanel>
    );
  }
  return (
    <div className="space-y-3">
      {posts.map((post) => (
        <PostCard key={post.id} post={post} />
      ))}
      <ShowMore
        shown={posts.length}
        total={undefined}
        hasMore={hasMore}
        loading={loadingMore}
        onClick={showMore}
      />
      {error && (
        <p role="alert" className="text-center text-sm text-error">
          The feed could not be refreshed.{' '}
          <button type="button" className="underline" onClick={retry}>
            Try again
          </button>
        </p>
      )}
    </div>
  );
}

const chip = (active: boolean) =>
  cn(
    'shrink-0 rounded-full px-2.5 py-1 text-xs font-medium transition-colors',
    active
      ? 'bg-foreground text-background'
      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
  );

function Feed() {
  const router = useRouter();
  const params = useSearchParams();
  const { workspaces } = useMyWorkspaces();
  const { institutions } = useInstitutions();

  const get = (filter: Filter) => params.get(filter) || undefined;
  const category = postCategorySchema.options.find(
    (c) => c === get('category'),
  );
  const visibility = SCOPES.find((s) => s.value === get('visibility'))?.value;
  const since = SINCE.find((s) => s.value === get('since'))?.value;
  const workspaceId = get('club');
  const organizationId = get('institution');
  const authorId = get('author');

  const setFilters = (changes: Partial<Record<Filter, string | undefined>>) => {
    const next = new URLSearchParams(window.location.search);
    for (const [filter, value] of Object.entries(changes)) {
      if (value) next.set(filter, value);
      else next.delete(filter);
    }
    router.replace(`/feed${next.size ? `?${next}` : ''}`, { scroll: false });
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="mx-auto w-full max-w-2xl space-y-3">
        <header className="flex items-center gap-3">
          <h1 className="mr-auto text-2xl">Feed</h1>
          <div
            role="group"
            aria-label="Whose posts"
            className="flex rounded-full border border-border p-0.5"
          >
            {SCOPES.map((s) => (
              <button
                key={s.label}
                type="button"
                aria-pressed={visibility === s.value}
                onClick={() => setFilters({ visibility: s.value })}
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-medium transition-colors',
                  visibility === s.value
                    ? 'bg-foreground text-background'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
          <FilterMenu
            activeFilters={
              [workspaceId, organizationId, since].filter(Boolean).length
            }
            onClearFilters={() =>
              setFilters({
                club: undefined,
                institution: undefined,
                since: undefined,
              })
            }
          >
            <FilterSelect
              id="feed-club"
              label="Club or lab"
              allLabel="All my clubs"
              options={(workspaces ?? []).map((w) => ({
                value: w.id,
                label: w.name,
              }))}
              value={workspaceId}
              onChange={(value) => setFilters({ club: value })}
            />
            <FilterSelect
              id="feed-institution"
              label="Institution"
              allLabel="All institutions"
              options={(institutions ?? []).map((i) => ({
                value: i.id,
                label: i.name,
              }))}
              value={organizationId}
              onChange={(value) => setFilters({ institution: value })}
            />
            <FilterSelect
              id="feed-since"
              label="Date"
              allLabel="Any time"
              options={[...SINCE]}
              value={since}
              onChange={(value) => setFilters({ since: value })}
            />
          </FilterMenu>
        </header>

        <PostComposer />

        <div
          role="group"
          aria-label="Filter by type"
          className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1"
        >
          <button
            type="button"
            onClick={() => setFilters({ category: undefined })}
            aria-pressed={!category}
            className={chip(!category)}
          >
            All
          </button>
          {postCategorySchema.options.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() =>
                setFilters({ category: category === c ? undefined : c })
              }
              aria-pressed={category === c}
              className={chip(category === c)}
            >
              {postCategoryLabel[c]}
            </button>
          ))}
        </div>

        {authorId && (
          <AuthorChip
            id={authorId}
            onRemove={() => setFilters({ author: undefined })}
          />
        )}
        <PostList
          filters={{
            category,
            visibility,
            since,
            workspaceId,
            organizationId,
            authorId,
          }}
          onShowAll={() => router.replace('/feed')}
        />
      </div>
      <SideRail>
        <ComingUp />
        <RecentlyVerified />
      </SideRail>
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
