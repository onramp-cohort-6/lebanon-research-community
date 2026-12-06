'use client';

import Link from 'next/link';
import { use } from 'react';
import { ArrowLeft } from 'lucide-react';
import { usePost } from '@/hooks/use-posts';
import { Skeleton } from '@/components/ui/skeleton';
import { PostCard } from '@/components/post-card';
import { Discussion } from '@/components/discussion';
import { ErrorPanel } from '@/components/state-panel';

export default function PostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { post, error, isLoading } = usePost(id);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link
        href="/home"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Feed
      </Link>
      {error ? (
        <ErrorPanel error={error} />
      ) : isLoading || !post ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : (
        <>
          <PostCard post={post} linked={false} />
          <Discussion postId={post.id} />
        </>
      )}
    </div>
  );
}
