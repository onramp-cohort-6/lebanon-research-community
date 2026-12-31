'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Loader2, Plus } from 'lucide-react';
import {
  clubCreateRequestSchema,
  type ClubCreateBody,
  type ClubCreateRequest,
} from '@repo/contracts';
import { useCreateClub } from '@/hooks/use-clubs';
import { ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { ClubFormFields } from '@/components/club-form-fields';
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
  paperAddPolicy: 'MODERATORS',
  subtopics: [],
};

/** The create-club form: the creator becomes the club's admin (task-6). */
export function CreateClubDialog() {
  const router = useRouter();
  const createClub = useCreateClub();
  const [open, setOpen] = useState(false);
  const form = useForm<ClubCreateRequest, unknown, ClubCreateBody>({
    resolver: zodResolver(clubCreateRequestSchema),
    defaultValues: EMPTY,
  });
  const { handleSubmit, reset } = form;
  const { isSubmitting } = form.formState;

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
          <ClubFormFields form={form} />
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
