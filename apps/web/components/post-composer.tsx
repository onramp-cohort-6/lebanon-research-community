'use client';

import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Loader2, Sparkles, Undo2, X } from 'lucide-react';
import {
  postCategorySchema,
  postCreateRequestSchema,
  type PaperCardResponse,
  type PostAssistAction,
  type PostCreateRequest,
  type PostTagSuggestionResponse,
} from '@repo/contracts';
import { ApiError } from '@/lib/api';
import { categoryLabel } from '@/lib/format';
import { useCreatePost } from '@/hooks/use-posts';
import { suggestPostTags, usePostAssist } from '@/hooks/use-ai-tools';
import { topicName } from '@/lib/topics';
import { toastAiError } from '@/components/ai/ai-error';
import { usePaperSearch } from '@/hooks/use-feed';
import { useMyWorkspaces } from '@/hooks/use-workspaces';
import { useUser } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ResearcherAvatar } from '@/components/researcher-avatar';

const PUBLIC = '__public';

const ASSIST: { action: PostAssistAction; label: string }[] = [
  { action: 'DRAFT', label: 'Draft from notes' },
  { action: 'POLISH', label: 'Polish' },
  { action: 'SHORTEN', label: 'Shorten' },
  { action: 'FROM_PAPER', label: 'Introduce the paper' },
];

function PaperPicker({
  value,
  onChange,
}: {
  value: PaperCardResponse | null;
  onChange: (p: PaperCardResponse | null) => void;
}) {
  const [q, setQ] = useState('');
  const { papers, isLoading } = usePaperSearch({ q }, q.trim().length > 1);

  if (value) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-border p-3">
        <div className="min-w-0 flex-1">
          <p className="eyebrow">Attached paper</p>
          <p className="line-clamp-2 text-sm font-semibold">{value.title}</p>
        </div>
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-label="Remove paper"
          className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Input
        id="attach-paper"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search by title, author or institution"
        autoComplete="off"
      />
      {q.trim().length > 1 && (
        <ul className="max-h-48 overflow-y-auto rounded-xl border border-border">
          {isLoading && !papers ? (
            <li className="px-3 py-2 text-sm text-muted-foreground">
              Searching…
            </li>
          ) : papers?.length ? (
            papers.slice(0, 6).map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(p);
                    setQ('');
                  }}
                  className="block w-full px-3 py-2 text-left text-sm hover:bg-muted"
                >
                  <span className="line-clamp-1 font-medium">{p.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {p.institutions.join(', ')}
                    {p.year ? ` · ${p.year}` : ''}
                  </span>
                </button>
              </li>
            ))
          ) : (
            <li className="px-3 py-2 text-sm text-muted-foreground">
              No papers match “{q}”.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

/** "Start a post" bar that opens the composer dialog. */
export function PostComposer({
  defaultWorkspace,
}: {
  defaultWorkspace?: string;
}) {
  const [open, setOpen] = useState(false);
  const [paper, setPaper] = useState<PaperCardResponse | null>(null);
  const { user } = useUser({ redirectOnUnauthenticated: false });
  const { workspaces } = useMyWorkspaces();
  const createPost = useCreatePost();
  const groups = workspaces?.filter((w) => w.kind !== 'PERSONAL') ?? [];

  const {
    control,
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<PostCreateRequest>({
    resolver: zodResolver(postCreateRequestSchema),
    defaultValues: {
      category: 'DISCUSSION',
      visibility: defaultWorkspace ? 'WORKSPACE' : 'PUBLIC',
      workspaceSlug: defaultWorkspace,
      body: '',
    },
  });

  const assist = usePostAssist();
  const [previousBody, setPreviousBody] = useState<string | null>(null);
  const [tags, setTags] = useState<PostTagSuggestionResponse | null>(null);
  const body = watch('body');
  const category = watch('category');

  // Suggest a type and topics once the author pauses typing
  useEffect(() => {
    if (!open || (body?.trim().length ?? 0) < 20) {
      setTags(null);
      return;
    }
    const t = setTimeout(() => {
      suggestPostTags({ body })
        .then(setTags)
        .catch(() => setTags(null));
    }, 700);
    return () => clearTimeout(t);
  }, [body, open]);

  const runAssist = async (action: PostAssistAction) => {
    try {
      const res = await assist.run({
        action,
        body: body ?? '',
        paperId: paper?.id,
      });
      setPreviousBody(body ?? '');
      setValue('body', res.body, { shouldValidate: true });
    } catch (e) {
      toastAiError(e, 'The writing help did not run. Try again.');
    }
  };

  const close = () => {
    setOpen(false);
    setPaper(null);
    setPreviousBody(null);
    setTags(null);
    reset();
  };

  const submit = async (data: PostCreateRequest) => {
    try {
      await createPost({
        ...data,
        attachment: paper ? { type: 'PAPER', paperId: paper.id } : undefined,
      });
      toast.success('Posted');
      close();
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'Your post was not published.',
      );
    }
  };

  return (
    <>
      <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3 md:p-4">
        <ResearcherAvatar
          name={user?.name ?? user?.email ?? 'You'}
          className="h-10 w-10 text-xs"
        />
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="h-10 flex-1 rounded-full border border-border px-4 text-left text-sm text-muted-foreground transition-colors hover:border-gray-400"
        >
          Share a paper, an event or a question
        </button>
      </div>

      <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl">
          <form onSubmit={handleSubmit(submit)} className="space-y-5">
            <DialogHeader>
              <DialogTitle className="font-display text-xl">
                New post
              </DialogTitle>
              <DialogDescription>
                Club-only posts are visible to that club’s members and cannot be
                shared outside it.
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="post-category">Type</Label>
                <Controller
                  control={control}
                  name="category"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="post-category" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {postCategorySchema.options.map((c) => (
                          <SelectItem key={c} value={c}>
                            {categoryLabel[c]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="post-audience">Who can see it</Label>
                <Controller
                  control={control}
                  name="workspaceSlug"
                  render={({ field }) => (
                    <Controller
                      control={control}
                      name="visibility"
                      render={({ field: vis }) => (
                        <Select
                          value={
                            vis.value === 'PUBLIC'
                              ? PUBLIC
                              : (field.value ?? PUBLIC)
                          }
                          onValueChange={(v) => {
                            vis.onChange(v === PUBLIC ? 'PUBLIC' : 'WORKSPACE');
                            field.onChange(v === PUBLIC ? undefined : v);
                          }}
                        >
                          <SelectTrigger id="post-audience" className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={PUBLIC}>Everyone</SelectItem>
                            {groups.map((w) => (
                              <SelectItem key={w.slug} value={w.slug}>
                                Members of {w.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                  )}
                />
                {errors.workspaceSlug && (
                  <p className="text-sm text-error">
                    {errors.workspaceSlug.message}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="post-body">Post</Label>
              <Textarea
                id="post-body"
                rows={5}
                placeholder="What should people know?"
                aria-invalid={!!errors.body}
                className="resize-none"
                {...register('body')}
              />
              {errors.body && (
                <p className="text-sm text-error">{errors.body.message}</p>
              )}
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-muted/60 p-1.5">
                <span className="flex items-center gap-1 px-1.5 text-xs font-semibold text-cedar-800">
                  {assist.isRunning ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  Write with AI
                </span>
                {ASSIST.map((a) => (
                  <button
                    key={a.action}
                    type="button"
                    disabled={
                      assist.isRunning ||
                      (a.action === 'FROM_PAPER'
                        ? !paper
                        : !(body ?? '').trim())
                    }
                    title={
                      a.action === 'FROM_PAPER' && !paper
                        ? 'Attach a paper first'
                        : undefined
                    }
                    onClick={() => runAssist(a.action)}
                    className="rounded-full bg-card px-2.5 py-1 text-xs font-medium shadow-xs hover:bg-background disabled:opacity-50"
                  >
                    {a.label}
                  </button>
                ))}
                {previousBody !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      setValue('body', previousBody);
                      setPreviousBody(null);
                    }}
                    className="ml-auto inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                  >
                    <Undo2 className="h-3.5 w-3.5" /> Undo
                  </button>
                )}
              </div>
              {tags &&
                (tags.category !== category || tags.topics.length > 0) && (
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <Sparkles className="h-3.5 w-3.5 text-cedar-700" />
                    Looks like{' '}
                    <span className="font-semibold text-foreground">
                      {categoryLabel[tags.category]}
                    </span>
                    {tags.topics.length > 0 &&
                      ` about ${tags.topics.map(topicName).join(' and ')}`}
                    {tags.category !== category && (
                      <button
                        type="button"
                        onClick={() => setValue('category', tags.category)}
                        className="font-semibold text-cedar-700 hover:underline"
                      >
                        Use this type
                      </button>
                    )}
                  </p>
                )}
              <p className="text-xs text-muted-foreground">
                AI only suggests text. Nothing is posted until you press Post.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="attach-paper">Attach a paper (optional)</Label>
              <PaperPicker value={paper} onChange={setPaper} />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                className="rounded-full"
                onClick={close}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting}
                className="rounded-full px-5"
              >
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Post
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
