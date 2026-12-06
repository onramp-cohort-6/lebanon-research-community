import Link from 'next/link';
import type { PostAuthor, PostResponse } from '@repo/contracts';
import { categoryLabel, timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ResearcherAvatar } from '@/components/researcher-avatar';
import { PostActions } from '@/components/post-actions';
import { PostAttachmentView } from '@/components/post-attachment';

function AuthorBlock({ author }: { author: PostAuthor }) {
  if (author.kind === 'ORGANIZATION') {
    return (
      <>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-foreground font-mono text-[10px] font-semibold text-background">
          {author.shortName.slice(0, 4)}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">
            {author.name}
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            Organization
          </span>
        </span>
      </>
    );
  }
  return (
    <>
      <ResearcherAvatar name={author.name} className="h-10 w-10 text-xs" />
      <span className="min-w-0">
        <Link
          href={`/community/${author.id}`}
          className="relative z-10 block truncate text-sm font-semibold hover:underline"
        >
          {author.name}
        </Link>
        <span className="block truncate text-xs text-muted-foreground">
          {author.headline}
        </span>
      </span>
    </>
  );
}

export function PostMeta({ post }: { post: PostResponse }) {
  return (
    <p className="text-xs text-muted-foreground">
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
        'relative space-y-3 rounded-2xl border border-border bg-card p-4 md:p-5',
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
      <header className="flex items-center gap-3">
        <AuthorBlock author={post.author} />
      </header>
      <PostMeta post={post} />
      <p
        className={cn(
          'text-[15px] leading-relaxed whitespace-pre-line',
          linked && 'line-clamp-6',
        )}
      >
        {post.body}
      </p>
      {post.attachment && !hideAttachment && (
        <PostAttachmentView attachment={post.attachment} />
      )}
      <div className="border-t border-border pt-2">
        <PostActions post={post} />
      </div>
    </article>
  );
}
