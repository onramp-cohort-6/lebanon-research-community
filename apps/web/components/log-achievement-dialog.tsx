'use client';

import { useState, type ReactNode } from 'react';
import type { z } from 'zod';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Loader2, Plus, Sparkles } from 'lucide-react';
import {
  achievementCreateRequestSchema,
  achievementTypeSchema,
  type AchievementCreateRequest,
  type AchievementExtractResponse,
  type AchievementResponse,
} from '@repo/contracts';
import { useInstitutions } from '@/hooks/use-institutions';
import { RequestInstitutionDialog } from '@/components/request-institution-dialog';
import { ApiError } from '@/lib/api';
import { useAchievementExtract } from '@/hooks/use-ai-tools';
import { Textarea } from '@/components/ui/textarea';
import { Mark } from '@/components/provenance';
import { toastAiError } from '@/components/ai/ai-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

const typeLabel: Record<AchievementCreateRequest['type'], string> = {
  PUBLICATION: 'Publication',
  GRANT: 'Grant',
  AWARD: 'Award',
  PATENT: 'Patent',
  CONFERENCE: 'Conference talk',
  DATASET: 'Dataset',
};

type FormInput = z.input<typeof achievementCreateRequestSchema>;
type Candidate = AchievementExtractResponse['candidates'][number];

/** Paste a CV or DOIs; AI lists entries the user can drop into the form. */
function FillFromCv({ onPick }: { onPick: (c: Candidate) => void }) {
  const [text, setText] = useState('');
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const { run, isRunning } = useAchievementExtract();
  const find = async () => {
    try {
      setCandidates((await run({ text })).candidates);
    } catch (e) {
      toastAiError(e, 'Nothing was read from the text. Try again.');
    }
  };
  return (
    <details className="group rounded-xl border border-border bg-muted/40 p-3">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold">
        <Sparkles className="h-4 w-4 text-cedar-700" /> Fill from your CV
        <span className="font-normal text-muted-foreground">(AI)</span>
      </summary>
      <div className="mt-3 space-y-2">
        <Label htmlFor="ach-cv" className="sr-only">
          CV text or DOIs
        </Label>
        <Textarea
          id="ach-cv"
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            'Paste your CV, a reference list or DOIs, one per line.\ne.g. “Dialect robustness of Arabic LMs”, ACL 2025, 10.18653/v1/2025.acl-long.1'
          }
          className="resize-none bg-card text-sm"
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="bg-card"
          disabled={isRunning || text.trim().length < 10}
          onClick={find}
        >
          {isRunning && <Loader2 className="h-4 w-4 animate-spin" />} Find
          entries
        </Button>
        {candidates &&
          (candidates.length ? (
            <ul className="divide-y divide-border rounded-lg border border-border bg-card">
              {candidates.map((c, i) => (
                <li
                  key={i}
                  className="flex items-start gap-3 px-3 py-2 text-sm"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{c.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {typeLabel[c.type]} · {c.year}
                      {c.venue && ` · ${c.venue}`}
                    </p>
                  </div>
                  <Mark tone={c.confidence === 'HIGH' ? 'verified' : 'neutral'}>
                    {c.confidence.toLowerCase()}
                  </Mark>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => onPick(c)}
                  >
                    Use
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              No entries with a year or DOI were found.
            </p>
          ))}
      </div>
    </details>
  );
}

// What saving an edit does to an entry that was already sent (task-12: any
// edit of an asked entry goes back to PENDING and through the same check)
function editWarning(entry: AchievementResponse): string | null {
  const org = entry.institution?.shortName ?? 'the institution';
  switch (entry.status) {
    case 'VERIFIED':
      return `Saving removes the Verified mark and sends the entry back to ${org} to check again.`;
    case 'REJECTED':
      return `Saving sends the entry back to ${org} to check again.`;
    case 'PENDING':
      return `Saving sends the changed entry to ${org}; it moves to the end of their queue.`;
    default:
      return null;
  }
}

/** Logs a new achievement, or edits one when `entry` is given. */
function startValues(entry?: AchievementResponse): FormInput {
  return entry
    ? {
        type: entry.type,
        title: entry.title,
        year: entry.year,
        proofUrl: entry.proofUrl ?? '',
        institutionId: entry.institution?.id,
        unitId: entry.unit?.id,
      }
    : {
        type: 'PUBLICATION',
        title: '',
        year: new Date().getFullYear(),
        proofUrl: '',
      };
}

export function LogAchievementDialog({
  onSave,
  entry,
  trigger,
}: {
  onSave: (b: AchievementCreateRequest) => Promise<AchievementResponse>;
  entry?: AchievementResponse;
  trigger?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const warning = entry ? editWarning(entry) : null;
  const { institutions } = useInstitutions();
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormInput, unknown, AchievementCreateRequest>({
    resolver: zodResolver(achievementCreateRequestSchema),
    defaultValues: startValues(entry),
  });

  // The form keeps its first values; an edit must start from the entry as it
  // is now (it may have changed since), and a cancelled edit must not linger.
  // Reset only on opening, never while the person types.
  const openDialog = (next: boolean) => {
    if (next && entry) reset(startValues(entry));
    setOpen(next);
  };

  const onSubmit = async (data: AchievementCreateRequest) => {
    try {
      const saved = await onSave(data);
      const org = saved.institution?.shortName;
      toast.success(
        entry
          ? saved.status === 'PENDING'
            ? `Saved. Sent back to ${org} to check.`
            : 'Saved.'
          : org
            ? `Logged. Ask ${org} to verify it from your record.`
            : 'Logged as self-reported.',
      );
      if (!entry) reset();
      setOpen(false);
    } catch (e) {
      toast.error(
        e instanceof ApiError
          ? e.message
          : 'The achievement could not be saved.',
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={openDialog}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button>
            <Plus className="h-4 w-4" /> Log achievement
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">
              {entry ? 'Edit the entry' : 'Log an achievement'}
            </DialogTitle>
            <DialogDescription>
              Name the institution where you did this work. Once logged, you can
              ask its admins to verify the entry.
            </DialogDescription>
          </DialogHeader>
          {warning && (
            <p
              role="alert"
              className="rounded-xl border border-warning/40 bg-warning-light p-3 text-sm text-ink"
            >
              {warning}
            </p>
          )}
          {!entry && (
            <FillFromCv
              onPick={(c) => {
                setValue('type', c.type);
                setValue('title', c.title, { shouldValidate: true });
                setValue('year', c.year);
                setValue('proofUrl', c.proofUrl ?? '');
                toast.success('Filled in. Check the details before logging.');
              }}
            />
          )}
          <div className="grid gap-4 sm:grid-cols-[1fr_110px]">
            <div className="space-y-2">
              <Label htmlFor="ach-type">Type</Label>
              <Controller
                control={control}
                name="type"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="ach-type" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {achievementTypeSchema.options.map((t) => (
                        <SelectItem key={t} value={t}>
                          {typeLabel[t]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ach-year">Year</Label>
              <Input
                id="ach-year"
                inputMode="numeric"
                aria-invalid={!!errors.year}
                {...register('year')}
              />
            </div>
          </div>
          {errors.year && (
            <p className="text-sm text-error">
              Enter a year between 1950 and 2100.
            </p>
          )}
          <div className="space-y-2">
            <Label htmlFor="ach-title">Title</Label>
            <Input
              id="ach-title"
              aria-invalid={!!errors.title}
              {...register('title')}
            />
            {errors.title && (
              <p className="text-sm text-error">{errors.title.message}</p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="ach-proof">DOI or URL as proof</Label>
            <Input
              id="ach-proof"
              type="url"
              placeholder="https://doi.org/…"
              aria-invalid={!!errors.proofUrl}
              {...register('proofUrl')}
            />
            {errors.proofUrl && (
              <p className="text-sm text-error">{errors.proofUrl.message}</p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="ach-inst">Verifying institution</Label>
            <Controller
              control={control}
              name="institutionId"
              render={({ field }) => (
                <Select
                  value={field.value ?? 'none'}
                  onValueChange={(v) => {
                    field.onChange(v === 'none' ? undefined : v);
                    // A unit belongs to one institution: changing it drops the unit
                    setValue('unitId', undefined);
                  }}
                >
                  <SelectTrigger id="ach-inst" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None (self-reported)</SelectItem>
                    {institutions?.map((i) => (
                      <SelectItem key={i.id} value={i.id}>
                        {i.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <RequestInstitutionDialog />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}{' '}
              {entry ? 'Save' : 'Log achievement'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
