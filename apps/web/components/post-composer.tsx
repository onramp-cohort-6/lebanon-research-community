'use client';

import { useState } from 'react';
import { Controller, useForm, type Control } from 'react-hook-form';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import {
  postCategorySchema,
  postCreateRequestSchema,
  type PostCategory,
  type PostCreateRequest,
} from '@repo/contracts';
import { useVerificationQueue } from '@/hooks/use-achievements';
import { useUser } from '@/hooks/use-auth';
import { useCreatePost } from '@/hooks/use-posts';
import { useMyWorkspaces } from '@/hooks/use-workspaces';
import { ApiError } from '@/lib/api';
import { postCategoryLabel } from '@/lib/format';
import { fileUrl } from '@/lib/upload';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ResearcherAvatar } from '@/components/researcher-avatar';

const EVERYONE = 'everyone';
const MYSELF = 'myself';

// What the form shows: a club's id or everyone, an institution's id or yourself
type PostForm = {
  category: PostCategory;
  audience: string;
  postAs: string;
  body: string;
};

/** An institution is in no club, so what it posts is always public. */
function toRequest(form: PostForm): PostCreateRequest {
  const { category, audience, postAs, body } = form;
  if (postAs !== MYSELF) {
    return { visibility: 'PUBLIC', category, body, organizationId: postAs };
  }
  if (audience === EVERYONE) return { visibility: 'PUBLIC', category, body };
  return { visibility: 'WORKSPACE', category, body, workspaceId: audience };
}

/** The API's own rules; the selects cannot be wrong, so only the text can. */
function checkBody(_: string, form: PostForm) {
  const result = postCreateRequestSchema.safeParse(toRequest(form));
  return result.success || result.error.issues[0]?.message;
}

/** The "Start a post" bar and the form it opens. */
export function PostComposer() {
  const { user } = useUser();
  const [open, setOpen] = useState(false);
  const [posting, setPosting] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Closing while posting would not stop the post
        if (!posting) setOpen(next);
      }}
    >
      <div className="flex items-center gap-2.5 rounded-2xl border border-border bg-card p-2">
        <ResearcherAvatar
          name={user?.name || 'You'}
          src={fileUrl(user?.avatarUrl)}
          size="sm"
        />
        <DialogTrigger className="h-8 min-w-0 flex-1 truncate rounded-full bg-muted/70 px-3.5 text-left text-sm text-muted-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-4 focus-visible:ring-cedar-500/15">
          Share news, an event or a question
        </DialogTrigger>
      </div>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-3xl">
        {/* Mounted on open, so it always starts empty */}
        <ComposerForm
          onPostingChange={setPosting}
          onClose={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function ComposerForm({
  onPostingChange,
  onClose,
}: {
  onPostingChange: (posting: boolean) => void;
  onClose: () => void;
}) {
  const { workspaces } = useMyWorkspaces();
  const { institutions } = useVerificationQueue();
  const administered = institutions?.filter((i) => i.wholeInstitution) ?? [];
  const createPost = useCreatePost();
  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<PostForm>({
    defaultValues: {
      category: 'DISCUSSION',
      audience: EVERYONE,
      postAs: MYSELF,
      body: '',
    },
  });
  const asInstitution = watch('postAs') !== MYSELF;

  const submit = async (form: PostForm) => {
    onPostingChange(true);
    try {
      await createPost(toRequest(form));
      toast.success('Posted.');
      onClose();
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'Your post was not published.',
      );
    } finally {
      onPostingChange(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(submit)} className="space-y-5">
      <DialogHeader>
        <DialogTitle className="font-display text-2xl">New post</DialogTitle>
        <DialogDescription>
          A post for a club is seen by its members only.
        </DialogDescription>
      </DialogHeader>
      {administered.length > 0 && (
        <FormSelect
          control={control}
          name="postAs"
          label="Post as"
          options={[
            { value: MYSELF, label: 'Myself' },
            ...administered.map((i) => ({ value: i.id, label: i.name })),
          ]}
        />
      )}
      <div className="space-y-4">
        <FormSelect
          control={control}
          name="category"
          label="Type"
          options={postCategorySchema.options.map((value) => ({
            value,
            label: postCategoryLabel[value],
          }))}
        />
        {asInstitution ? (
          <div className="space-y-2">
            <p className="text-sm leading-none font-medium">Who can see it</p>
            <p className="text-sm text-muted-foreground">
              Everyone. An institution posts publicly.
            </p>
          </div>
        ) : (
          <FormSelect
            control={control}
            name="audience"
            label="Who can see it"
            options={[
              { value: EVERYONE, label: 'Everyone' },
              ...(workspaces ?? []).map((w) => ({
                value: w.id,
                label: `Members of ${w.name}`,
              })),
            ]}
          />
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="post-body">Post</Label>
        <Textarea
          id="post-body"
          rows={6}
          maxLength={3000}
          placeholder="What should people know?"
          aria-invalid={!!errors.body}
          aria-describedby={errors.body ? 'post-body-error' : undefined}
          {...register('body', { validate: checkBody })}
        />
        {errors.body && (
          <p id="post-body-error" className="text-sm text-error">
            {errors.body.message}
          </p>
        )}
      </div>
      <DialogFooter>
        <Button
          type="button"
          variant="ghost"
          disabled={isSubmitting}
          className="rounded-full"
          onClick={onClose}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting} className="rounded-full">
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />} Post
        </Button>
      </DialogFooter>
    </form>
  );
}

function FormSelect({
  control,
  name,
  label,
  options,
}: {
  control: Control<PostForm>;
  name: 'category' | 'audience' | 'postAs';
  label: string;
  options: { value: string; label: string }[];
}) {
  const id = `post-${name}`;
  return (
    <div className="min-w-0 space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <Select value={field.value} onValueChange={field.onChange}>
            <SelectTrigger id={id} className="w-full shadow-none">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      />
    </div>
  );
}
