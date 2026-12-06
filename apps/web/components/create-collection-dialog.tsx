'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import {
  collectionCreateRequestSchema,
  type CollectionCreateRequest,
  type CollectionResponse,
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

export function CreateCollectionDialog({
  onCreate,
}: {
  onCreate: (b: CollectionCreateRequest) => Promise<CollectionResponse>;
}) {
  const [open, setOpen] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CollectionCreateRequest>({
    resolver: zodResolver(collectionCreateRequestSchema),
    defaultValues: { name: '', description: '' },
  });

  const submit = async (data: CollectionCreateRequest) => {
    try {
      const created = await onCreate({
        ...data,
        description: data.description || undefined,
      });
      toast.success(`Created “${created.name}”`);
      reset();
      setOpen(false);
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'The list could not be created.',
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="rounded-full">New list</Button>
      </DialogTrigger>
      <DialogContent className="rounded-3xl">
        <form onSubmit={handleSubmit(submit)} className="space-y-5">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              New list
            </DialogTitle>
            <DialogDescription>
              Group papers for a project, a course or a chapter.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="col-name">Name</Label>
            <Input
              id="col-name"
              placeholder="Thesis · chapter 3"
              aria-invalid={!!errors.name}
              {...register('name')}
            />
            {errors.name && (
              <p className="text-sm text-error">{errors.name.message}</p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="col-desc">Description (optional)</Label>
            <Input
              id="col-desc"
              placeholder="What goes in here?"
              {...register('description')}
            />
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
              disabled={isSubmitting}
              className="rounded-full"
            >
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}{' '}
              Create list
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
