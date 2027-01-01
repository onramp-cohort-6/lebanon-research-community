'use client';

import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Loader2, Settings } from 'lucide-react';
import {
  clubCreateRequestSchema,
  paperAddPolicySchema,
  type ClubCreateBody,
  type ClubCreateRequest,
  type ClubDetailResponse,
  type ClubUpdateRequest,
} from '@repo/contracts';
import { ApiError } from '@/lib/api';
import { kindLabel, paperAddPolicyLabel } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { ClubFormFields } from '@/components/club-form-fields';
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

const valuesOf = (club: ClubDetailResponse): ClubCreateRequest => ({
  name: club.name,
  description: club.description,
  cadence: club.cadence,
  city: club.city ?? '',
  joinPolicy: club.joinPolicy,
  paperAddPolicy: club.paperAddPolicy,
  subtopics: club.subtopicSlugs,
});

/** An admin edits the club's settings (task-49). */
export function ClubSettingsDialog({
  club,
  update,
}: {
  club: ClubDetailResponse;
  update: (body: ClubUpdateRequest) => Promise<ClubDetailResponse>;
}) {
  const [open, setOpen] = useState(false);
  const form = useForm<ClubCreateRequest, unknown, ClubCreateBody>({
    resolver: zodResolver(clubCreateRequestSchema),
    defaultValues: valuesOf(club),
  });
  const { handleSubmit, reset } = form;
  const { dirtyFields, isDirty, isSubmitting } = form.formState;

  const submit = async (body: ClubCreateBody) => {
    // Only what this admin changed, so a page left open does not undo
    // another admin's edit
    // A list's dirty flags miss a removal, so the tags are compared whole, and
    // sorted: one removed and added back only moved
    const tagsChanged =
      [...body.subtopics].sort().join() !==
      [...(form.formState.defaultValues?.subtopics ?? [])].sort().join();
    const changes: ClubUpdateRequest = {
      ...(dirtyFields.name && { name: body.name }),
      ...(dirtyFields.description && { description: body.description }),
      ...(dirtyFields.cadence && { cadence: body.cadence }),
      ...(dirtyFields.city && { city: body.city }),
      ...(dirtyFields.joinPolicy && { joinPolicy: body.joinPolicy }),
      ...(dirtyFields.paperAddPolicy && {
        paperAddPolicy: body.paperAddPolicy,
      }),
      ...(tagsChanged && { subtopics: body.subtopics }),
    };
    try {
      await update(changes);
      toast.success('Settings saved.');
      setOpen(false);
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'The settings could not be saved.',
      );
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Closing while saving would not stop the save
        if (isSubmitting) return;
        // Opening starts from the saved settings, which may have changed since
        if (next) reset(valuesOf(club));
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" className="w-full bg-card">
          <Settings className="h-4 w-4" /> Settings
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-3xl">
        <form onSubmit={handleSubmit(submit)} className="space-y-5">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              {kindLabel[club.kind]} settings
            </DialogTitle>
            <DialogDescription>
              A new name keeps the same web address, so old links still work.
            </DialogDescription>
          </DialogHeader>
          <ClubFormFields form={form} />
          <p className="text-sm text-gray-600">
            If you change who can join, requests already waiting and invitations
            already sent stay valid.
          </p>
          <div className="space-y-2">
            <Label htmlFor="club-paper-add-policy">
              Who can add papers to the library
            </Label>
            <Controller
              control={form.control}
              name="paperAddPolicy"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger
                    id="club-paper-add-policy"
                    className="w-full"
                    aria-describedby="club-paper-add-policy-hint"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {paperAddPolicySchema.options.map((p) => (
                      <SelectItem key={p} value={p}>
                        {paperAddPolicyLabel[p]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <p
              id="club-paper-add-policy-hint"
              className="text-sm text-gray-600"
            >
              Only admins and moderators can remove a paper, because its notes
              and chats go with it.
            </p>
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
              disabled={isSubmitting || !isDirty}
              className="rounded-full"
            >
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}{' '}
              Save settings
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
