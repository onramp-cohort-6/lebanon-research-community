'use client';

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Loader2, Lock, Pin, Users, X } from 'lucide-react';
import {
  paperNoteUpdateRequestSchema,
  type MembershipRole,
  type NoteVisibility,
  type PaperNoteResponse,
  type PaperNoteThread,
  type PaperNoteUpdateRequest,
} from '@repo/contracts';
import { usePaperNotes } from '@/hooks/use-paper-notes';
import { ApiError } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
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
import { ErrorPanel } from '@/components/state-panel';

const problem = (e: unknown, fallback: string) =>
  toast.error(e instanceof ApiError ? e.message : fallback);

const visibilities: { value: NoteVisibility; icon: typeof Lock }[] = [
  { value: 'PRIVATE', icon: Lock },
  { value: 'WORKSPACE', icon: Users },
];

/** The text box of a new note, a reply or an edit. */
function NoteForm({
  id,
  label,
  action,
  initial = '',
  focusOn,
  onSave,
  onCancel,
  children,
}: {
  id: string;
  label: string;
  action: string;
  initial?: string;
  focusOn?: string | null; // focuses the box whenever this is set or changes
  onSave: (body: PaperNoteUpdateRequest) => Promise<unknown>;
  onCancel?: () => void;
  children?: React.ReactNode;
}) {
  const {
    register,
    handleSubmit,
    reset,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<PaperNoteUpdateRequest>({
    resolver: zodResolver(paperNoteUpdateRequestSchema),
    defaultValues: { body: initial },
  });
  useEffect(() => {
    if (focusOn) setFocus('body');
  }, [focusOn, setFocus]);

  const submit = async (data: PaperNoteUpdateRequest) => {
    try {
      await onSave(data);
      reset({ body: '' });
      onCancel?.();
    } catch (e) {
      problem(e, 'Your note was not saved.');
    }
  };

  return (
    <form onSubmit={handleSubmit(submit)} className="space-y-2">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Textarea
        id={id}
        rows={3}
        placeholder={label}
        className="resize-y rounded-2xl bg-card"
        aria-invalid={!!errors.body}
        aria-describedby={errors.body ? `${id}-error` : undefined}
        {...register('body')}
      />
      {errors.body && (
        <p id={`${id}-error`} className="text-xs text-error">
          {errors.body.message}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>{children}</div>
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
            {action}
          </Button>
        </div>
      </div>
    </form>
  );
}

function Action({
  onClick,
  children,
}: {
  onClick: () => void;
  children: React.ReactNode;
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

export function PaperNotes({
  workspaceId,
  paperId,
  group,
  role,
  anchor,
  onAnchorClear,
  passageLabel,
  onPassage,
}: {
  workspaceId: string;
  paperId: string;
  group: 'club' | 'lab'; // what this workspace is called
  role: MembershipRole;
  anchor: string | null; // the passage the next note is about
  onAnchorClear: () => void;
  passageLabel: (paragraphId: string) => string | null; // null: no longer in the text
  onPassage: (paragraphId: string) => void;
}) {
  const api = usePaperNotes(workspaceId, paperId);
  // Private unless chosen: a note shared by mistake cannot be unread
  const [visibility, setVisibility] = useState<NoteVisibility>('PRIVATE');
  const [open, setOpen] = useState<{
    id: string;
    as: 'reply' | 'edit';
  } | null>(null);
  const [deleting, setDeleting] = useState<PaperNoteResponse | null>(null);
  const [pending, setPending] = useState(false);
  const moderator = role !== 'MEMBER';

  const confirmDelete = async () => {
    if (!deleting) return;
    setPending(true);
    try {
      await api.remove(deleting.id);
    } catch (e) {
      problem(e, 'The note was not deleted.');
    } finally {
      setPending(false);
      setDeleting(null);
    }
  };
  const togglePin = async (note: PaperNoteResponse) => {
    try {
      await (note.isPinned ? api.unpin(note.id) : api.pin(note.id));
    } catch (e) {
      problem(e, 'The pin was not changed.');
    }
  };

  const renderNote = (note: PaperNoteResponse) => {
    if (note.isDeleted) {
      return <p className="text-sm text-gray-600 italic">Note deleted</p>;
    }
    const mine = note.author?.id === api.userId;
    const isPrivate = note.visibility === 'PRIVATE';
    const passage = note.paragraphId && passageLabel(note.paragraphId);
    return (
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-1.5 text-sm">
          <span className="font-semibold">{note.author?.name}</span>
          <span className="text-xs text-muted-foreground">
            {timeAgo(note.createdAt)}
            {note.editedAt && ' · edited'}
          </span>
          {isPrivate && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Lock className="h-3 w-3" /> Only you
            </span>
          )}
          {passage && (
            <button
              type="button"
              onClick={() => onPassage(note.paragraphId!)}
              className="font-mono text-xs text-cedar-700 hover:underline"
            >
              {passage}
            </button>
          )}
        </p>
        {open?.id === note.id && open.as === 'edit' ? (
          <div className="mt-2">
            <NoteForm
              id={`edit-${note.id}`}
              label="Edit your note"
              action="Save"
              initial={note.body}
              focusOn={note.id}
              onSave={(body) => api.edit(note.id, body)}
              onCancel={() => setOpen(null)}
            />
          </div>
        ) : (
          <>
            <p className="mt-1 text-sm leading-relaxed break-words whitespace-pre-line text-gray-800">
              {note.body}
            </p>
            <div className="mt-1 -ml-2 flex flex-wrap">
              {!note.parentId && (
                <Action onClick={() => setOpen({ id: note.id, as: 'reply' })}>
                  Reply
                </Action>
              )}
              {mine && (
                <Action onClick={() => setOpen({ id: note.id, as: 'edit' })}>
                  Edit
                </Action>
              )}
              {(mine || moderator) && (
                <Action onClick={() => setDeleting(note)}>Delete</Action>
              )}
              {moderator && !note.parentId && !isPrivate && (
                <Action onClick={() => void togglePin(note)}>
                  {note.isPinned ? 'Unpin' : 'Pin as critique'}
                </Action>
              )}
            </div>
          </>
        )}
      </div>
    );
  };

  const renderThread = (thread: PaperNoteThread) => {
    const replying = open?.id === thread.id && open.as === 'reply';
    return (
      <>
        {renderNote(thread)}
        {(thread.replies.length > 0 || replying) && (
          <div className="mt-3 space-y-3 border-l-2 border-border pl-3">
            {thread.replies.map((r) => (
              <div key={r.id}>{renderNote(r)}</div>
            ))}
            {replying && (
              <NoteForm
                id={`reply-${thread.id}`}
                label={`Reply to ${thread.author?.name ?? 'this note'}`}
                action="Reply"
                focusOn={thread.id}
                onSave={({ body }) => api.create({ body, parentId: thread.id })}
                onCancel={() => setOpen(null)}
              />
            )}
          </div>
        )}
      </>
    );
  };

  return (
    <section
      aria-labelledby="notes-title"
      className="overflow-hidden rounded-3xl border border-border bg-card"
    >
      <header className="border-b border-border bg-cedar-50/60 px-4 pt-4 pb-3">
        <h2
          id="notes-title"
          className="font-sans text-sm font-semibold text-ink"
        >
          Notes
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-gray-600">
          Keep a note to yourself, or share it with the {group}. To write about
          a passage, use the note button beside it.
        </p>
      </header>
      <div className="space-y-5 p-4 lg:max-h-[calc(100vh-17rem)] lg:overflow-y-auto">
        <NoteForm
          id="new-note"
          label="Write a note"
          action="Add note"
          focusOn={anchor}
          onSave={async ({ body }) => {
            await api.create({
              body,
              visibility,
              ...(anchor ? { paragraphId: anchor } : {}),
            });
            onAnchorClear();
            setVisibility('PRIVATE'); // sharing is chosen each time
          }}
        >
          <div className="space-y-2">
            {anchor && (
              <p className="inline-flex items-center gap-1 rounded-full bg-cedar-50 py-0.5 pr-1 pl-2.5 font-mono text-xs text-cedar-800">
                About {passageLabel(anchor) ?? 'a passage'}
                <button
                  type="button"
                  aria-label="Not about this passage"
                  onClick={onAnchorClear}
                  className="rounded-full p-0.5 hover:bg-muted"
                >
                  <X className="h-3 w-3" />
                </button>
              </p>
            )}
            <div
              role="radiogroup"
              aria-label="Who can see it"
              className="flex rounded-full border border-input p-0.5"
            >
              {visibilities.map(({ value, icon: Icon }) => (
                <label
                  key={value}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium has-focus-visible:ring-2 has-focus-visible:ring-ring',
                    visibility === value
                      ? 'bg-cedar-700 text-white'
                      : 'text-gray-600',
                  )}
                >
                  <input
                    type="radio"
                    name="note-visibility"
                    value={value}
                    checked={visibility === value}
                    onChange={() => setVisibility(value)}
                    className="sr-only"
                  />
                  <Icon className="h-3 w-3" />{' '}
                  {value === 'PRIVATE' ? 'Only me' : `The ${group}`}
                </label>
              ))}
            </div>
          </div>
        </NoteForm>

        {api.pinned && (
          <div className="rounded-2xl border border-cedar-700/30 bg-cedar-50/60 p-3">
            <p className="eyebrow mb-2 flex items-center gap-1">
              <Pin className="h-3 w-3" /> Pinned critique
            </p>
            {renderThread(api.pinned)}
          </div>
        )}

        {/* A failed refresh keeps the notes, and a reply being written */}
        {api.error && !api.notes ? (
          <ErrorPanel error={api.error} />
        ) : api.isLoading || !api.notes ? (
          <div className="space-y-3">
            <Skeleton className="h-16 rounded-2xl" />
            <Skeleton className="h-16 rounded-2xl" />
          </div>
        ) : api.notes.length > 0 ? (
          <ul className="space-y-5">
            {api.notes.map((n) => (
              <li key={n.id}>{renderThread(n)}</li>
            ))}
          </ul>
        ) : (
          !api.pinned && (
            <p className="rounded-2xl bg-muted/60 p-4 text-center text-sm text-muted-foreground">
              No notes yet.
            </p>
          )
        )}
        {api.hasMore && (
          <Button
            variant="outline"
            size="sm"
            className="w-full rounded-full"
            disabled={api.loadingMore}
            onClick={api.showMore}
          >
            Show more
          </Button>
        )}
      </div>

      <Dialog
        open={!!deleting}
        onOpenChange={(next) => !next && !pending && setDeleting(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete this note?</DialogTitle>
            <DialogDescription>
              Its text is gone for good. Replies to it stay, under a &quot;Note
              deleted&quot; line.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => setDeleting(null)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() => void confirmDelete()}
            >
              {pending && <Loader2 className="h-4 w-4 animate-spin" />} Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
