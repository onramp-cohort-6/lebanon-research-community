'use client';

import { useState } from 'react';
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

export function LogAchievementDialog({
  onCreate,
}: {
  onCreate: (b: AchievementCreateRequest) => Promise<AchievementResponse>;
}) {
  const [open, setOpen] = useState(false);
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
    defaultValues: {
      type: 'PUBLICATION',
      title: '',
      year: new Date().getFullYear(),
      proofUrl: '',
    },
  });

  const onSubmit = async (data: AchievementCreateRequest) => {
    try {
      const created = await onCreate(data);
      toast.success(
        created.status === 'PENDING'
          ? `Logged. Sent to ${created.institution?.shortName} for verification.`
          : 'Logged as self-reported.',
      );
      reset();
      setOpen(false);
    } catch (e) {
      toast.error(
        e instanceof ApiError
          ? e.message
          : 'The achievement could not be logged.',
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4" /> Log achievement
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">
              Log an achievement
            </DialogTitle>
            <DialogDescription>
              Name an institution to request verification from its admins.
              Without one, the entry stays self-reported.
            </DialogDescription>
          </DialogHeader>
          <FillFromCv
            onPick={(c) => {
              setValue('type', c.type);
              setValue('title', c.title, { shouldValidate: true });
              setValue('year', c.year);
              setValue('proofUrl', c.proofUrl ?? '');
              toast.success('Filled in. Check the details before logging.');
            }}
          />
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
                  onValueChange={(v) =>
                    field.onChange(v === 'none' ? undefined : v)
                  }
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
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />} Log
              achievement
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
