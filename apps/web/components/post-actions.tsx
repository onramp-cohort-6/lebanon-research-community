'use client';

import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { Bookmark, MessageCircle, PartyPopper, ThumbsUp } from 'lucide-react';
import type { PostReactionType, PostResponse } from '@repo/contracts';
import { ApiError } from '@/lib/api';
import { setReaction, setSaved, useRefreshPosts } from '@/hooks/use-posts';
import { cn } from '@/lib/utils';
import { ShareButton } from '@/components/paper-actions';

const action =
  'inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium tabular-nums transition-colors';
const idle = 'text-muted-foreground hover:bg-muted hover:text-foreground';
const on = 'bg-cedar-50 text-cedar-800';

/**
 * Reactions, comments, save and share. Achievement posts lead with
 * "Congratulate"; everything else with "Like". Club-only posts have no
 * share button because they cannot leave the club.
 */
export function PostActions({ post }: { post: PostResponse }) {
  const refresh = useRefreshPosts();
  const [state, setState] = useState<Pick<
    PostResponse,
    'reactions' | 'viewerReaction'
  > | null>(null);
  const [saved, setSavedState] = useState<boolean | null>(null);
  const { reactions, viewerReaction } = state ?? post;
  const isSaved = saved ?? post.viewerHasSaved;
  const primary: PostReactionType =
    post.category === 'ACHIEVEMENT' ? 'CONGRATULATE' : 'LIKE';

  const react = async (type: PostReactionType) => {
    const next = viewerReaction === type ? null : type;
    const previous = state;
    // Optimistic: move the viewer's one reaction to the new type
    const counts = { ...reactions };
    if (viewerReaction === 'LIKE') counts.like -= 1;
    if (viewerReaction === 'CONGRATULATE') counts.congratulate -= 1;
    if (next === 'LIKE') counts.like += 1;
    if (next === 'CONGRATULATE') counts.congratulate += 1;
    setState({ reactions: counts, viewerReaction: next });
    try {
      setState(await setReaction(post.id, next));
      void refresh();
    } catch (e) {
      setState(previous);
      toast.error(
        e instanceof ApiError ? e.message : 'Your reaction was not saved.',
      );
    }
  };

  const toggleSave = async () => {
    const next = !isSaved;
    setSavedState(next);
    try {
      await setSaved(post.id, next);
      toast.success(next ? 'Post saved' : 'Removed from saved posts');
      void refresh();
    } catch (e) {
      setSavedState(!next);
      toast.error(
        e instanceof ApiError ? e.message : 'The post was not saved.',
      );
    }
  };

  const reactionButton = (type: PostReactionType) => {
    const count = type === 'LIKE' ? reactions.like : reactions.congratulate;
    const active = viewerReaction === type;
    return (
      <button
        type="button"
        onClick={() => react(type)}
        aria-pressed={active}
        aria-label={type === 'LIKE' ? 'Like' : 'Congratulate'}
        className={cn(action, active ? on : idle)}
      >
        {type === 'LIKE' ? (
          <ThumbsUp className={cn('h-4 w-4', active && 'fill-current')} />
        ) : (
          <PartyPopper className="h-4 w-4" />
        )}
        <span className={cn(type === 'CONGRATULATE' && 'hidden sm:inline')}>
          {type === 'LIKE' ? 'Like' : 'Congratulate'}
        </span>
        {count > 0 && (
          <span className={active ? '' : 'text-foreground'}>{count}</span>
        )}
      </button>
    );
  };

  return (
    <div className="relative z-10 flex flex-wrap items-center gap-1">
      {reactionButton(primary)}
      {primary === 'CONGRATULATE' && reactionButton('LIKE')}
      <Link href={`/posts/${post.id}#comments`} className={cn(action, idle)}>
        <MessageCircle className="h-4 w-4" />
        <span className="hidden sm:inline">Comment</span>
        {post.commentCount > 0 && (
          <span className="text-foreground">{post.commentCount}</span>
        )}
      </Link>
      <span className="ml-auto flex items-center gap-1">
        <button
          type="button"
          onClick={toggleSave}
          aria-pressed={isSaved}
          aria-label={isSaved ? 'Saved' : 'Save post'}
          className={cn(action, isSaved ? on : idle)}
        >
          <Bookmark className={cn('h-4 w-4', isSaved && 'fill-current')} />
          <span className="hidden sm:inline">{isSaved ? 'Saved' : 'Save'}</span>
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
