'use client';

import Link from 'next/link';
import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronRight } from 'lucide-react';
import { useCollections } from '@/hooks/use-collections';
import { useSavedPosts } from '@/hooks/use-posts';
import { useMyWorkspaces } from '@/hooks/use-workspaces';
import { kindLabel, roleLabel } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { CollectionCard } from '@/components/collection-card';
import { ShowMore } from '@/components/connection-person-row';
import { CreateCollectionDialog } from '@/components/create-collection-dialog';
import { PostCard } from '@/components/post-card';
import { ErrorPanel, StatePanel } from '@/components/state-panel';

const TABS = [
  { value: 'lists', label: 'Reading lists' },
  { value: 'saved', label: 'Saved posts' },
  { value: 'workspaces', label: 'Workspaces' },
] as const;
type Tab = (typeof TABS)[number]['value'];

function ReadingLists() {
  const { collections, error, isLoading } = useCollections();
  if (error) return <ErrorPanel error={error} />;
  if (isLoading || !collections)
    return <Skeleton className="h-48 rounded-2xl" />;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {collections.map((c) => (
        <CollectionCard key={c.id} collection={c} />
      ))}
    </div>
  );
}

function SavedPosts() {
  const { posts, error, hasMore, loadingMore, showMore } = useSavedPosts();
  if (error && !posts) return <ErrorPanel error={error} />;
  if (!posts) return <Skeleton className="h-48 rounded-2xl" />;
  if (!posts.length) {
    return (
      <StatePanel
        title="No saved posts"
        action={
          <Button asChild size="sm">
            <Link href="/feed">Go to the feed</Link>
          </Button>
        }
      >
        Choose Save on any post to keep it here.
      </StatePanel>
    );
  }
  return (
    <div className="max-w-2xl space-y-3">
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
    </div>
  );
}

function Workspaces() {
  const { workspaces, error, isLoading } = useMyWorkspaces();
  if (error) return <ErrorPanel error={error} />;
  if (isLoading || !workspaces) {
    return <Skeleton className="h-48 rounded-2xl" />;
  }
  if (!workspaces.length) {
    return (
      <StatePanel
        title="No workspaces yet"
        action={
          <Button asChild size="sm">
            <Link href="/clubs">Browse clubs</Link>
          </Button>
        }
      >
        Join a club or create one, and its papers, notes and sessions open from
        here.
      </StatePanel>
    );
  }
  return (
    <div className="max-w-2xl space-y-3">
      <p className="text-sm text-muted-foreground">
        Papers, notes and AI answers in a workspace are visible to its members
        only.
      </p>
      <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
        {workspaces.map((w) => (
          <li key={w.id}>
            <Link
              href={`/w/${w.slug}`}
              className="flex items-center gap-4 px-4 py-3.5 hover:bg-muted/50"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{w.name}</span>
                <span className="text-xs text-muted-foreground">
                  {kindLabel[w.kind]} · {roleLabel[w.role]}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Library() {
  const router = useRouter();
  const params = useSearchParams();
  const raw = params.get('tab');
  const tab: Tab = raw === 'workspaces' || raw === 'saved' ? raw : 'lists';
  const { create } = useCollections();

  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="text-2xl">Library</h1>
        {tab === 'lists' && <CreateCollectionDialog onCreate={create} />}
      </header>

      <div
        role="tablist"
        aria-label="Library sections"
        className="no-scrollbar flex gap-6 overflow-x-auto border-b border-border"
      >
        {TABS.map((t) => (
          <button
            key={t.value}
            role="tab"
            aria-selected={tab === t.value}
            onClick={() =>
              router.replace(
                t.value === 'lists' ? '/library' : `/library?tab=${t.value}`,
                { scroll: false },
              )
            }
            className={cn(
              '-mb-px shrink-0 border-b-2 pb-2.5 text-sm font-semibold transition-colors',
              tab === t.value
                ? 'border-foreground text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'lists' ? (
        <ReadingLists />
      ) : tab === 'saved' ? (
        <SavedPosts />
      ) : (
        <Workspaces />
      )}
    </div>
  );
}

export default function LibraryPage() {
  return (
    <Suspense>
      <Library />
    </Suspense>
  );
}
