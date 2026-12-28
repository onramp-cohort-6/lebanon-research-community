'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import {
  postCommentCreateRequestSchema,
  type PostCommentCreateRequest,
  type PostCommentResponse,
} from '@repo/contracts';
import { useComments } from '@/hooks/use-posts';
import { useUser } from '@/hooks/use-auth';
import { ApiError } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { ShowMore } from '@/components/connection-person-row';
import { ResearcherAvatar } from '@/components/researcher-avatar';
import { ErrorPanel } from '@/components/state-panel';

const problem = (e: unknown, fallback: string) =>
  toast.error(e instanceof ApiError ? e.message : fallback);

/** The text box of a new comment or, with `parentId`, of a reply. */
function CommentForm({
  parentId,
  label,
  onSubmit,
  onCancel,
}: {
  parentId?: string;
  label: string;
  onSubmit: (body: PostCommentCreateRequest) => Promise<unknown>;
  onCancel?: () => void;
}) {
  const { user } = useUser({ redirectOnUnauthenticated: false });
  const {
    register,
    handleSubmit,
    reset,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<PostCommentCreateRequest>({
    resolver: zodResolver(postCommentCreateRequestSchema),
    defaultValues: { body: '', parentId },
  });
  useEffect(() => {
    if (parentId) setFocus('body');
  }, [parentId, setFocus]);

  const submit = async (data: PostCommentCreateRequest) => {
    try {
      await onSubmit(data);
      reset();
      onCancel?.();
    } catch (e) {
      problem(e, 'Your comment was not posted.');
    }
  };

  const id = `comment-${parentId ?? 'new'}`;
  return (
    <form onSubmit={handleSubmit(submit)} className="flex gap-3">
      <ResearcherAvatar name={user?.name ?? 'You'} size="sm" className="mt-1" />
      <div className="min-w-0 flex-1 space-y-2">
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
        <Textarea
          id={id}
          rows={parentId ? 2 : 3}
          placeholder={label}
          className="resize-none rounded-2xl bg-card"
          aria-invalid={!!errors.body}
          aria-describedby={errors.body ? `${id}-error` : undefined}
          {...register('body')}
        />
        <div className="flex items-center justify-between gap-2">
          <span id={`${id}-error`} className="text-xs text-error">
            {errors.body?.message}
          </span>
          <div className="flex gap-2">
            {onCancel && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="rounded-full"
                onClick={onCancel}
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
              {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {parentId ? 'Reply' : 'Comment'}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}

function CommentAction({
  onClick,
  children,
}: {
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-7 items-center rounded-full px-2 text-xs font-semibold text-muted-foreground hover:bg-muted"
    >
      {children}
    </button>
  );
}

function Comment({
  comment,
  onReply,
  onDelete,
  children,
}: {
  comment: PostCommentResponse;
  onReply?: () => void;
  onDelete: () => void;
  children?: ReactNode;
}) {
  const { author } = comment;
  if (!author) {
    return (
      <div>
        <p className="text-sm text-gray-600 italic">Comment deleted</p>
        {children}
      </div>
    );
  }
  return (
    <div className="flex gap-3">
      <ResearcherAvatar name={author.name} size="sm" className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <p className="text-sm">
          <Link
            href={`/community/${author.id}`}
            className="font-semibold hover:underline"
          >
            {author.name}
          </Link>
          <span className="text-muted-foreground">
            {' '}
            · {timeAgo(comment.createdAt)}
          </span>
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {author.headline}
        </p>
        <p className="mt-1.5 text-[14.5px] leading-relaxed break-words whitespace-pre-line text-gray-800">
          {comment.body}
        </p>
        <div className="mt-0.5 -ml-2 flex">
          {onReply && <CommentAction onClick={onReply}>Reply</CommentAction>}
          {comment.viewerCanDelete && (
            <CommentAction onClick={onDelete}>Delete</CommentAction>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

function DeleteCommentDialog({
  comment,
  onClose,
  onConfirm,
}: {
  comment: PostCommentResponse | null;
  onClose: () => void;
  onConfirm: (id: string) => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const confirm = async () => {
    if (!comment) return;
    setPending(true);
    try {
      await onConfirm(comment.id);
    } catch (e) {
      problem(e, 'The comment was not deleted.');
    } finally {
      setPending(false);
      onClose();
    }
  };
  return (
    <Dialog
      open={!!comment}
      onOpenChange={(next) => !next && !pending && onClose()}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete this comment?</DialogTitle>
          <DialogDescription>
            Its text is gone for good. Replies to it stay, under a &quot;Comment
            deleted&quot; line.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() => void confirm()}
          >
            {pending && <Loader2 className="h-4 w-4 animate-spin" />} Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A post's comments and their replies, one level deep. */
export function Discussion({ postId }: { postId: string }) {
  const api = useComments(postId);
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<PostCommentResponse | null>(null);
  const section = useRef<HTMLElement>(null);

  // The post loads after the page, too late for the browser to jump here
  useEffect(() => {
    if (window.location.hash === '#comments') section.current?.scrollIntoView();
  }, []);

  // The post is readable but its discussion is not: its author left the club
  if (api.error?.status === 404) return null;

  return (
    <section
      ref={section}
      id="comments"
      aria-labelledby="comments-title"
      className="scroll-mt-24 space-y-4"
    >
      <h2 id="comments-title" className="flex items-center gap-2">
        Comments
        {api.total !== undefined && (
          <span className="rounded-full bg-muted px-2.5 py-0.5 font-sans text-sm font-semibold text-muted-foreground">
            {api.total}
          </span>
        )}
      </h2>
      <CommentForm label="Add a comment" onSubmit={api.add} />
      {/* A failed refresh keeps the comments, and a reply being written */}
      {api.error && !api.comments ? (
        <ErrorPanel error={api.error} />
      ) : !api.comments ? (
        <div className="space-y-4">
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
        </div>
      ) : api.comments.length === 0 ? (
        <p className="rounded-2xl bg-muted/60 p-4 text-center text-sm text-muted-foreground">
          No comments yet.
        </p>
      ) : (
        <ul className="space-y-4">
          {api.comments.map((thread) => (
            <li key={thread.id}>
              <Comment
                comment={thread}
                onReply={() => setReplyTo(thread.id)}
                onDelete={() => setDeleting(thread)}
              >
                {(thread.replies.length > 0 || replyTo === thread.id) && (
                  <div className="mt-3 space-y-4 border-l-2 border-border pl-4">
                    {thread.replies.map((reply) => (
                      <Comment
                        key={reply.id}
                        comment={reply}
                        onDelete={() => setDeleting(reply)}
                      />
                    ))}
                    {replyTo === thread.id && (
                      <CommentForm
                        parentId={thread.id}
                        label={`Reply to ${thread.author?.name ?? 'this comment'}`}
                        onSubmit={api.add}
                        onCancel={() => setReplyTo(null)}
                      />
                    )}
                  </div>
                )}
              </Comment>
            </li>
          ))}
        </ul>
      )}
      <ShowMore
        shown={api.comments?.length ?? 0}
        total={undefined}
        hasMore={api.hasMore}
        loading={api.loadingMore}
        onClick={api.showMore}
      />
      <DeleteCommentDialog
        comment={deleting}
        onClose={() => setDeleting(null)}
        onConfirm={api.remove}
      />
    </section>
  );
}
