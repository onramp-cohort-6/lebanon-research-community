'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Loader2, Plus } from 'lucide-react';
import {
  paperAddRequestSchema,
  type PaperAddRequest,
  type WorkspacePaperResponse,
} from '@repo/contracts';
import { ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

export function AddPaperDialog({
  onAdd,
}: {
  onAdd: (b: PaperAddRequest) => Promise<WorkspacePaperResponse>;
}) {
  const [open, setOpen] = useState(false);
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PaperAddRequest>({
    resolver: zodResolver(paperAddRequestSchema),
    defaultValues: { source: 'ARXIV', identifier: '' },
  });
  const source = watch('source');

  const onSubmit = async (data: PaperAddRequest) => {
    try {
      await onAdd(data);
      toast.success('Paper added. Indexing has started.');
      reset();
      setOpen(false);
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'The paper could not be added.',
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4" /> Add paper
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">
              Add a paper
            </DialogTitle>
            <DialogDescription>
              We fetch the metadata and full text, then index it for search and
              AI help in this workspace only.
            </DialogDescription>
          </DialogHeader>
          <div
            role="radiogroup"
            aria-label="Source"
            className="grid grid-cols-2 rounded-md border border-input p-0.5"
          >
            {(['ARXIV', 'DOI'] as const).map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={source === s}
                onClick={() => setValue('source', s)}
                className={cn(
                  'rounded py-1.5 text-sm',
                  source === s
                    ? 'bg-cedar-700 text-white'
                    : 'text-gray-600 hover:bg-gray-100',
                )}
              >
                {s === 'ARXIV' ? 'arXiv ID' : 'DOI'}
              </button>
            ))}
          </div>
          <div className="space-y-2">
            <Label htmlFor="identifier">
              {source === 'ARXIV' ? 'arXiv ID' : 'DOI'}
            </Label>
            <Input
              id="identifier"
              className="font-mono"
              placeholder={
                source === 'ARXIV' ? '2003.00104' : '10.18653/v1/N19-1423'
              }
              aria-invalid={!!errors.identifier}
              {...register('identifier')}
            />
            {errors.identifier && (
              <p className="text-sm text-error">{errors.identifier.message}</p>
            )}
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
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />} Add
              paper
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
