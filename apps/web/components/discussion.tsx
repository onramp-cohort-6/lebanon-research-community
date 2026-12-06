'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import {
  postCommentCreateRequestSchema,
  type PostCommentCreateRequest,
  type PostReply,
} from '@repo/contracts';
import { useComments } from '@/hooks/use-posts';
import { useUser } from '@/hooks/use-auth';
import { ApiError } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { ResearcherAvatar } from '@/components/researcher-avatar';
import { ErrorPanel } from '@/components/state-panel';

function Composer({
  onSubmit,
  parentId,
  placeholder,
  autoFocus,
  onDone,
}: {
  onSubmit: (b: PostCommentCreateRequest) => Promise<unknown>;
  parentId?: string;
  placeholder: string;
  autoFocus?: boolean;
  onDone?: () => void;
}) {
  const { user } = useUser({ redirectOnUnauthenticated: false });
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PostCommentCreateRequest>({
    resolver: zodResolver(postCommentCreateRequestSchema),
    defaultValues: { body: '', parentId },
  });

  const submit = async (data: PostCommentCreateRequest) => {
    try {
      await onSubmit({ ...data, parentId });
      reset({ body: '', parentId });
      onDone?.();
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'Your comment was not posted.',
      );
    }
  };

  return (
    <form onSubmit={handleSubmit(submit)} className="flex gap-3">
      <ResearcherAvatar name={user?.name ?? 'You'} size="sm" className="mt-1" />
      <div className="flex-1 space-y-2">
        <label htmlFor={`composer-${parentId ?? 'root'}`} className="sr-only">
          {placeholder}
        </label>
        <Textarea
          id={`composer-${parentId ?? 'root'}`}
          rows={parentId ? 2 : 3}
          autoFocus={autoFocus}
          placeholder={placeholder}
          className="resize-none rounded-2xl bg-card"
          aria-invalid={!!errors.body}
          {...register('body')}
        />
        <div className="flex items-center justify-between">
          <span className="text-xs text-error">{errors.body?.message}</span>
          <div className="flex gap-2">
            {onDone && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="rounded-full"
                onClick={onDone}
              >
                Cancel
              </Button>
            )}
            <Button
              type="submit"
              size="sm"
              disabled={isSubmitting}
              className="rounded-full px-4"
            >
              {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}{' '}
              {parentId ? 'Reply' : 'Comment'}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}

function Comment({
  comment,
  children,
  actions,
}: {
  comment: PostReply;
  children?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex gap-3">
      <ResearcherAvatar
        name={comment.author.name}
        size="sm"
        className="mt-0.5"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm">
          <Link
            href={`/community/${comment.author.id}`}
            className="font-semibold hover:underline"
          >
            {comment.author.name}
          </Link>
          <span className="text-muted-foreground">
            {' '}
            · {timeAgo(comment.createdAt)}
          </span>
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {comment.author.headline}
        </p>
        <p className="mt-2 text-[14.5px] leading-relaxed whitespace-pre-line text-gray-800">
          {comment.body}
        </p>
        <div className="mt-1 flex items-center gap-1">{actions}</div>
        {children}
      </div>
    </div>
  );
}

export function Discussion({ postId }: { postId: string }) {
  const { comments, total, error, isLoading, post } = useComments(postId);
  const [replyTo, setReplyTo] = useState<string | null>(null);

  return (
    <section
      id="comments"
      aria-labelledby="comments-title"
      className="scroll-mt-24 space-y-4"
    >
      <h2 id="comments-title" className="flex items-center gap-2">
        Comments{' '}
        <span className="rounded-full bg-muted px-2.5 py-0.5 font-sans text-sm font-semibold text-muted-foreground">
          {total ?? 0}
        </span>
      </h2>
      <Composer onSubmit={post} placeholder="Add a comment" />
      {error ? (
        <ErrorPanel error={error} />
      ) : isLoading ? (
        <div className="space-y-4">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
      ) : comments?.length ? (
        <ul className="space-y-4">
          {comments.map((c) => (
            <li key={c.id}>
              <Comment
                comment={c}
                actions={
                  <button
                    type="button"
                    onClick={() => setReplyTo(replyTo === c.id ? null : c.id)}
                    className="inline-flex h-7 items-center gap-1 rounded-full px-2 text-xs font-semibold text-muted-foreground hover:bg-muted"
                  >
                    Reply
                  </button>
                }
              >
                {(c.replies.length > 0 || replyTo === c.id) && (
                  <div className="mt-4 space-y-4 border-l-2 border-border pl-4">
                    {c.replies.map((r) => (
                      <Comment key={r.id} comment={r} />
                    ))}
                    {replyTo === c.id && (
                      <Composer
                        onSubmit={post}
                        parentId={c.id}
                        placeholder={`Reply to ${c.author.name}`}
                        autoFocus
                        onDone={() => setReplyTo(null)}
                      />
                    )}
                  </div>
                )}
              </Comment>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl bg-muted/60 px-4 py-4 text-center text-sm text-muted-foreground">
          No comments yet.
        </p>
      )}
    </section>
  );
}
