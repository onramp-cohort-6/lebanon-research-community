'use client';

import Link from 'next/link';
import { use } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { usePost } from '@/hooks/use-posts';
import { Skeleton } from '@/components/ui/skeleton';
import { Discussion } from '@/components/discussion';
import { PostCard } from '@/components/post-card';
import { ErrorPanel } from '@/components/state-panel';

export default function PostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { post, error } = usePost(id);
  // A refresh that fails, on a dropped connection, keeps the post on screen;
  // a 404 means it was deleted, or the reader has left its club
  const failed = error && (!post || error.status === 404);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link
        href="/feed"
        className="inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" /> Feed
      </Link>
      <h1 className="sr-only">Post</h1>
      {failed ? (
        <ErrorPanel error={error} />
      ) : !post ? (
        <Skeleton className="h-48 rounded-2xl" />
      ) : (
        <>
          <PostCard post={post} full onDeleted={() => router.push('/feed')} />
          <Discussion postId={post.id} />
        </>
      )}
    </div>
  );
}
