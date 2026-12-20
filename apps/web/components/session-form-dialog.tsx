'use client';

import { useState } from 'react';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import {
  clubSessionCreateRequestSchema,
  type ClubSessionCreateBody,
  type ClubSessionCreateRequest,
  type ClubSessionResponse,
} from '@repo/contracts';
import { useUser } from '@/hooks/use-auth';
import { useMembers } from '@/hooks/use-members';
import { useSaveSession } from '@/hooks/use-sessions';
import { ApiError } from '@/lib/api';
import { fromDateTimeInput, toDateTimeInput } from '@/lib/local-date-time';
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

const validate = zodResolver(clubSessionCreateRequestSchema);

// The form keeps the date as the input shows it, and sends it as an ISO time
const resolver: Resolver<
  ClubSessionCreateRequest,
  unknown,
  ClubSessionCreateBody
> = (values, context, options) =>
  validate(
    { ...values, startsAt: fromDateTimeInput(values.startsAt) },
    context,
    options,
  );

/** Schedules a session, or edits the one given (task-32). */
export function SessionFormDialog({
  workspaceId,
  session,
  children,
}: {
  workspaceId: string;
  session?: ClubSessionResponse;
  children: React.ReactNode; // the button that opens it
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Closing while saving would not stop the session from being saved
        if (!saving) setOpen(next);
      }}
    >
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-3xl">
        {/* Mounted on open, so it always starts from the latest details */}
        <SessionForm
          workspaceId={workspaceId}
          session={session}
          onSavingChange={setSaving}
          onClose={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function SessionForm({
  workspaceId,
  session,
  onSavingChange,
  onClose,
}: {
  workspaceId: string;
  session?: ClubSessionResponse;
  onSavingChange: (saving: boolean) => void;
  onClose: () => void;
}) {
  const { user } = useUser();
  const { members } = useMembers(workspaceId);
  const save = useSaveSession(workspaceId, session?.id);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ClubSessionCreateRequest, unknown, ClubSessionCreateBody>({
    resolver,
    defaultValues: {
      title: session?.title ?? '',
      startsAt: session ? toDateTimeInput(session.startsAt) : '',
      location: session?.location ?? '',
      meetingUrl: session?.meetingUrl ?? '',
      hostId: session ? (session.host?.id ?? '') : (user?.id ?? ''),
    },
  });

  const hosts = (members ?? [])
    .filter((m) => m.role !== 'MEMBER')
    .map((m) => m.user);
  // A host who is no longer a moderator can stay on a session being edited
  const current = session?.host;
  const options =
    current && !hosts.some((h) => h.id === current.id)
      ? [current, ...hosts]
      : hosts;

  const submit = async (body: ClubSessionCreateBody) => {
    onSavingChange(true);
    try {
      const saved = await save(body);
      toast.success(
        session ? 'Session updated.' : `Scheduled “${saved.title}”.`,
      );
      onClose();
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'The session could not be saved.',
      );
    } finally {
      onSavingChange(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(submit)} className="space-y-5">
      <DialogHeader>
        <DialogTitle className="font-display text-2xl">
          {session ? 'Edit session' : 'Schedule a session'}
        </DialogTitle>
        <DialogDescription>
          Every member sees it here and on their home page.
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-2">
        <Label htmlFor="session-title">Title</Label>
        <Input
          id="session-title"
          placeholder="Attention Is All You Need, sections 3–4"
          aria-invalid={!!errors.title}
          {...register('title')}
        />
        {errors.title && (
          <p className="text-sm text-error">{errors.title.message}</p>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="session-starts-at">Date and time</Label>
          <Input
            id="session-starts-at"
            type="datetime-local"
            aria-invalid={!!errors.startsAt}
            {...register('startsAt')}
          />
          {errors.startsAt && (
            <p className="text-sm text-error">{errors.startsAt.message}</p>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="session-host">Host</Label>
          <Controller
            control={control}
            name="hostId"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger
                  id="session-host"
                  className="w-full rounded-[10px] px-5 data-[size=default]:h-14"
                  aria-invalid={!!errors.hostId}
                >
                  <SelectValue placeholder="Pick a host" />
                </SelectTrigger>
                <SelectContent>
                  {options.map((h) => (
                    <SelectItem key={h.id} value={h.id}>
                      {h.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {errors.hostId && (
            <p className="text-sm text-error">{errors.hostId.message}</p>
          )}
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="session-location">Place (empty = online only)</Label>
        <Input
          id="session-location"
          placeholder="AUB, Bechtel 314"
          aria-invalid={!!errors.location}
          {...register('location')}
        />
        {errors.location && (
          <p className="text-sm text-error">{errors.location.message}</p>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="session-meeting-url">Online link (optional)</Label>
        <Input
          id="session-meeting-url"
          inputMode="url"
          placeholder="https://"
          aria-invalid={!!errors.meetingUrl}
          // A link also settles "Enter a place or an online link"
          {...register('meetingUrl', { deps: ['location'] })}
        />
        {errors.meetingUrl && (
          <p className="text-sm text-error">{errors.meetingUrl.message}</p>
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
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}{' '}
          {session ? 'Save changes' : 'Schedule session'}
        </Button>
      </DialogFooter>
    </form>
  );
}
