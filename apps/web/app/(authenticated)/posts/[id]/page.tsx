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
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link
        href="/feed"
        className="inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" /> Feed
      </Link>
      <h1 className="sr-only">Post</h1>
      {error ? (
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
