import Link from 'next/link';
import type { PostAuthor, PostResponse } from '@repo/contracts';
import { postCategoryLabel, timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { DeletePostButton } from '@/components/delete-post-button';
import { ShareButton } from '@/components/paper-actions';
import { ResearcherAvatar } from '@/components/researcher-avatar';

/** Avatar, then name and headline on one line, and what the post is under it. */
function PostHeader({ post }: { post: PostResponse }) {
  return (
    <header className="flex items-center gap-2.5">
      <AuthorMark author={post.author} />
      <div className="min-w-0 flex-1">
        <AuthorName author={post.author} />
        <p className="truncate text-xs text-muted-foreground">
          <span className="font-medium text-foreground">
            {postCategoryLabel[post.category]}
          </span>
          {' · '}
          {post.workspace ? (
            <span className="text-cedar-700">
              Members of {post.workspace.name}
            </span>
          ) : (
            'Public'
          )}
          {' · '}
          {timeAgo(post.createdAt)}
        </p>
      </div>
    </header>
  );
}

function AuthorMark({ author }: { author: PostAuthor }) {
  if (author.kind === 'USER') {
    return <ResearcherAvatar name={author.name} className="h-9 w-9 text-xs" />;
  }
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-foreground font-mono text-[9px] font-semibold text-background">
      {author.shortName.slice(0, 4)}
    </span>
  );
}

function AuthorName({ author }: { author: PostAuthor }) {
  const isPerson = author.kind === 'USER';
  return (
    <p className="truncate text-xs text-muted-foreground">
      {isPerson ? (
        <Link
          href={`/community/${author.id}`}
          className="relative z-10 text-sm font-semibold text-foreground hover:underline"
        >
          {author.name}
        </Link>
      ) : (
        <span className="text-sm font-semibold text-foreground">
          {author.name}
        </span>
      )}{' '}
      {isPerson ? author.headline : 'Institution'}
    </p>
  );
}

/**
 * One post. In the feed the whole card opens it, and the links and buttons
 * inside stay clickable; on its own page (`full`) nothing is cut.
 */
export function PostCard({
  post,
  full = false,
  onDeleted,
}: {
  post: PostResponse;
  full?: boolean;
  onDeleted?: () => void;
}) {
  // A club's post never leaves the club, so it has no share button
  const shareable = post.visibility === 'PUBLIC';
  return (
    <article
      className={cn(
        'relative space-y-2.5 rounded-2xl border border-border bg-card px-4 py-3.5',
        !full && 'transition-colors hover:border-gray-300',
      )}
    >
      {!full && (
        <Link
          href={`/posts/${post.id}`}
          className="absolute inset-0 rounded-2xl"
          aria-label={`Open post by ${post.author.name}`}
        />
      )}
      <PostHeader post={post} />
      <p
        className={cn(
          'leading-relaxed break-words whitespace-pre-line',
          full ? 'text-[15px]' : 'line-clamp-3 text-[14.5px]',
        )}
      >
        {post.body}
      </p>
      {(shareable || post.viewerCanDelete) && (
        <footer className="relative z-10 -mb-2 flex items-center justify-end gap-1 border-t border-border pt-1">
          {post.viewerCanDelete && (
            <DeletePostButton postId={post.id} onDeleted={onDeleted} />
          )}
          {shareable && (
            <ShareButton
              path={`/posts/${post.id}`}
              title={post.body.slice(0, 80)}
            />
          )}
        </footer>
      )}
    </article>
  );
}
