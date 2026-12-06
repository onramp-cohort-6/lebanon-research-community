import Link from 'next/link';
import type { ReactNode } from 'react';
import type { PostAuthor, PostResponse } from '@repo/contracts';
import { categoryLabel, timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ResearcherAvatar } from '@/components/researcher-avatar';
import { PostActions } from '@/components/post-actions';
import { PostAttachmentView } from '@/components/post-attachment';

/** Avatar, then name · headline on one line and the post meta under it. */
function AuthorBlock({
  author,
  meta,
}: {
  author: PostAuthor;
  meta: ReactNode;
}) {
  const org = author.kind === 'ORGANIZATION';
  return (
    <>
      {org ? (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-foreground font-mono text-[9px] font-semibold text-background">
          {author.shortName.slice(0, 4)}
        </span>
      ) : (
        <ResearcherAvatar name={author.name} className="h-9 w-9 text-xs" />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline gap-1.5">
          {org ? (
            <span className="shrink-0 text-sm font-semibold">
              {author.name}
            </span>
          ) : (
            <Link
              href={`/community/${author.id}`}
              className="relative z-10 shrink-0 text-sm font-semibold hover:underline"
            >
              {author.name}
            </Link>
          )}
          <span className="truncate text-xs text-muted-foreground">
            {org ? 'Organization' : author.headline}
          </span>
        </div>
        {meta}
      </div>
    </>
  );
}

export function PostMeta({ post }: { post: PostResponse }) {
  return (
    <p className="truncate text-xs text-muted-foreground">
      <span className="font-medium text-foreground">
        {categoryLabel[post.category]}
      </span>
      {' · '}
      {post.visibility === 'WORKSPACE' && post.workspace ? (
        <span className="text-cedar-700">Members of {post.workspace.name}</span>
      ) : (
        'Public'
      )}
      {' · '}
      {timeAgo(post.createdAt)}
    </p>
  );
}

/** One feed item. The whole card opens the post; links and buttons inside stay clickable. */
export function PostCard({
  post,
  linked = true,
  hideAttachment = false,
  className,
}: {
  post: PostResponse;
  linked?: boolean;
  hideAttachment?: boolean; // e.g. on the page of the attached paper itself
  className?: string;
}) {
  return (
    <article
      className={cn(
        'relative space-y-2.5 rounded-2xl border border-border bg-card px-4 pt-3.5 pb-1.5',
        linked && 'transition-colors hover:border-gray-300',
        className,
      )}
    >
      {linked && (
        <Link
          href={`/posts/${post.id}`}
          className="absolute inset-0 rounded-2xl"
          aria-label={`Open post by ${post.author.name}`}
        />
      )}
      <header className="flex items-center gap-2.5">
        <AuthorBlock author={post.author} meta={<PostMeta post={post} />} />
      </header>
      <p
        className={cn(
          'whitespace-pre-line',
          linked
            ? 'line-clamp-3 text-[14.5px] leading-relaxed'
            : 'text-[15px] leading-relaxed',
        )}
      >
        {post.body}
      </p>
      {post.attachment && !hideAttachment && (
        <PostAttachmentView attachment={post.attachment} />
      )}
      <div className="border-t border-border pt-1">
        <PostActions post={post} />
      </div>
    </article>
  );
}
