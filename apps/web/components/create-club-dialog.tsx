'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Loader2, Plus } from 'lucide-react';
import {
  clubCreateRequestSchema,
  joinPolicySchema,
  type ClubCreateBody,
  type ClubCreateRequest,
} from '@repo/contracts';
import { useCreateClub } from '@/hooks/use-clubs';
import { ApiError } from '@/lib/api';
import { joinPolicyLabel } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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

const EMPTY: ClubCreateRequest = {
  name: '',
  description: '',
  cadence: '',
  city: '',
  joinPolicy: 'APPROVAL_REQUIRED',
};

/** The create-club form: the creator becomes the club's admin (task-6). */
export function CreateClubDialog() {
  const router = useRouter();
  const createClub = useCreateClub();
  const [open, setOpen] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ClubCreateRequest, unknown, ClubCreateBody>({
    resolver: zodResolver(clubCreateRequestSchema),
    defaultValues: EMPTY,
  });

  const submit = async (body: ClubCreateBody) => {
    try {
      const club = await createClub(body);
      toast.success(`Created “${club.name}”. You are its admin.`);
      reset(EMPTY);
      setOpen(false);
      router.push(`/clubs/${club.slug}`);
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'The club could not be created.',
      );
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Closing while saving would not stop the club from being created
        if (!isSubmitting) setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button className="rounded-full">
          <Plus className="h-4 w-4" /> Create a club
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-3xl">
        <form onSubmit={handleSubmit(submit)} className="space-y-5">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              Create a club
            </DialogTitle>
            <DialogDescription>
              A reading group with its own private paper library. You become its
              admin.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="club-name">Name</Label>
            <Input
              id="club-name"
              placeholder="Beirut ML Reading Group"
              aria-invalid={!!errors.name}
              {...register('name')}
            />
            {errors.name && (
              <p className="text-sm text-error">{errors.name.message}</p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="club-description">Description (optional)</Label>
            <Textarea
              id="club-description"
              rows={3}
              placeholder="What do you read, and who is it for?"
              aria-invalid={!!errors.description}
              {...register('description')}
            />
            {errors.description && (
              <p className="text-sm text-error">{errors.description.message}</p>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="club-cadence">How often (optional)</Label>
              <Input
                id="club-cadence"
                placeholder="Weekly, Thursdays"
                aria-invalid={!!errors.cadence}
                {...register('cadence')}
              />
              {errors.cadence && (
                <p className="text-sm text-error">{errors.cadence.message}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="club-city">City (empty = online)</Label>
              <Input
                id="club-city"
                placeholder="Beirut"
                aria-invalid={!!errors.city}
                {...register('city')}
              />
              {errors.city && (
                <p className="text-sm text-error">{errors.city.message}</p>
              )}
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="club-join-policy">Who can join</Label>
            <Controller
              control={control}
              name="joinPolicy"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="club-join-policy" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {joinPolicySchema.options.map((p) => (
                      <SelectItem key={p} value={p}>
                        {joinPolicyLabel[p]}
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
              variant="ghost"
              disabled={isSubmitting}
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
              Create club
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
