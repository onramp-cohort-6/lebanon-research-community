'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { toast } from 'sonner';
import { Bookmark, MessageCircle, PartyPopper, ThumbsUp } from 'lucide-react';
import type { PostReactionType, PostResponse } from '@repo/contracts';
import { ApiError } from '@/lib/api';
import { useReact, useSavePost } from '@/hooks/use-posts';
import { cn } from '@/lib/utils';
import { DeletePostButton } from '@/components/delete-post-button';
import { ShareButton } from '@/components/paper-actions';

const action =
  'inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium tabular-nums transition-colors';
const idle = 'text-muted-foreground hover:bg-muted hover:text-foreground';
const on = 'bg-cedar-50 text-cedar-800';

const REACTIONS = {
  LIKE: { label: 'Like', icon: ThumbsUp, count: 'like' },
  CONGRATULATE: {
    label: 'Congratulate',
    icon: PartyPopper,
    count: 'congratulate',
  },
} as const;

/** Runs a change unless the last one is still being sent, so they land in order. */
function useOneAtATime() {
  const busy = useRef(false);
  return async (work: () => Promise<void>, fallback: string) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await work();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : fallback);
    } finally {
      busy.current = false;
    }
  };
}

/**
 * Reactions, comments, save and share. An achievement leads with
 * "Congratulate"; everything else offers "Like" only. A club's post has no
 * share button: it cannot leave the club.
 */
export function PostActions({
  post,
  onDeleted,
}: {
  post: PostResponse;
  onDeleted?: () => void;
}) {
  const setReaction = useReact();
  const setSaved = useSavePost();
  // Each on its own: a save must not be lost while a reaction is being sent
  const runReaction = useOneAtATime();
  const runSave = useOneAtATime();

  const react = (type: PostReactionType) =>
    runReaction(
      () => setReaction(post, post.viewerReaction === type ? null : type),
      'Your reaction was not saved.',
    );
  const toggleSave = () =>
    runSave(async () => {
      const next = !post.viewerHasSaved;
      await setSaved(post.id, next);
      toast.success(next ? 'Post saved' : 'Removed from saved posts');
    }, 'The post was not saved.');

  const offered: PostReactionType[] =
    post.category === 'ACHIEVEMENT' ? ['CONGRATULATE', 'LIKE'] : ['LIKE'];

  return (
    <div className="relative z-10 flex flex-wrap items-center gap-1">
      {offered.map((type) => {
        const { label, icon: Icon, count: key } = REACTIONS[type];
        const count = post.reactions[key];
        const active = post.viewerReaction === type;
        return (
          <button
            key={type}
            type="button"
            onClick={() => void react(type)}
            aria-pressed={active}
            aria-label={count > 0 ? `${label}, ${count}` : label}
            className={cn(action, active ? on : idle)}
          >
            <Icon
              className={cn(
                'h-4 w-4',
                active && type === 'LIKE' && 'fill-current',
              )}
            />
            <span className={cn(type === 'CONGRATULATE' && 'hidden sm:inline')}>
              {label}
            </span>
            {count > 0 && (
              <span className={active ? '' : 'text-foreground'}>{count}</span>
            )}
          </button>
        );
      })}
      <Link
        href={`/posts/${post.id}#comments`}
        aria-label={
          post.commentCount > 0 ? `Comments, ${post.commentCount}` : 'Comment'
        }
        className={cn(action, idle)}
      >
        <MessageCircle className="h-4 w-4" />
        <span className="hidden sm:inline">Comment</span>
        {post.commentCount > 0 && (
          <span className="text-foreground">{post.commentCount}</span>
        )}
      </Link>
      <span className="ml-auto flex items-center gap-1">
        {post.viewerCanDelete && (
          <DeletePostButton postId={post.id} onDeleted={onDeleted} />
        )}
        <button
          type="button"
          onClick={() => void toggleSave()}
          aria-pressed={post.viewerHasSaved}
          aria-label="Save post"
          className={cn(action, post.viewerHasSaved ? on : idle)}
        >
          <Bookmark
            className={cn('h-4 w-4', post.viewerHasSaved && 'fill-current')}
          />
          <span className="hidden sm:inline">
            {post.viewerHasSaved ? 'Saved' : 'Save'}
          </span>
        </button>
        {post.visibility === 'PUBLIC' && (
          <ShareButton
            path={`/posts/${post.id}`}
            title={post.body.slice(0, 80)}
          />
        )}
      </span>
    </div>
  );
}
