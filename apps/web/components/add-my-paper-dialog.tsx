'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Loader2, Plus } from 'lucide-react';
import {
  paperSubmissionCreateRequestSchema,
  type PaperSubmissionCreateRequest,
} from '@repo/contracts';
import { useAddMyPaper } from '@/hooks/use-my-papers';
import { ApiError } from '@/lib/api';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function AddMyPaperDialog({ onAdded }: { onAdded?: () => void }) {
  const [open, setOpen] = useState(false);
  const add = useAddMyPaper();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PaperSubmissionCreateRequest>({
    resolver: zodResolver(paperSubmissionCreateRequestSchema),
    defaultValues: { identifier: '' },
  });

  const onSubmit = async ({ identifier }: PaperSubmissionCreateRequest) => {
    try {
      await add(identifier);
      toast.success('Sent. We are looking the paper up.');
      reset();
      setOpen(false);
      onAdded?.();
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'The paper could not be added.',
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" className="rounded-full">
          <Plus className="h-4 w-4" /> Add my paper
        </Button>
      </DialogTrigger>
      <DialogContent className="rounded-2xl">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">
              Add my paper
            </DialogTitle>
            <DialogDescription>
              If your profile name is the same as one of the authors, the paper
              goes on your profile at once. Otherwise a platform admin checks it
              within 3 days.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="my-paper-id">DOI, arXiv ID or a link to one</Label>
            <Input
              id="my-paper-id"
              className="font-mono"
              placeholder="10.18653/v1/N19-1423"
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
              variant="ghost"
              className="rounded-full"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="rounded-full"
              disabled={isSubmitting}
            >
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Add my paper
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
