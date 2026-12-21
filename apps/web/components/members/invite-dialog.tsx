'use client';

import { useDeferredValue, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import {
  invitationCreateRequestSchema,
  membershipRoleSchema,
  type InvitationCreateRequest,
} from '@repo/contracts';
import { useResearchers } from '@/hooks/use-researchers';
import { ApiError } from '@/lib/api';
import { roleLabel } from '@/lib/format';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

type Person = { id: string; name: string };
type Invite = (body: InvitationCreateRequest) => Promise<void>;

/** Invites someone by email, or a person who already has an account. */
export function InviteDialog({
  memberIds,
  invite,
  children,
}: {
  memberIds: string[];
  invite: Invite;
  children: React.ReactNode; // the button that opens it
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-3xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            Invite someone
          </DialogTitle>
          <DialogDescription>
            They get an email with a link that works once, for 7 days. Inviting
            the same person again sends a new link and stops the old one.
          </DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="email">
          <TabsList className="mb-4 w-full bg-muted">
            <TabsTrigger value="email">By email</TabsTrigger>
            <TabsTrigger value="person">On CedarScholar</TabsTrigger>
          </TabsList>
          <TabsContent value="email">
            <InviteForm
              by="EMAIL"
              memberIds={memberIds}
              invite={invite}
              onClose={() => setOpen(false)}
            />
          </TabsContent>
          <TabsContent value="person">
            <InviteForm
              by="USER"
              memberIds={memberIds}
              invite={invite}
              onClose={() => setOpen(false)}
            />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

function InviteForm({
  by,
  memberIds,
  invite,
  onClose,
}: {
  by: InvitationCreateRequest['by'];
  memberIds: string[];
  invite: Invite;
  onClose: () => void;
}) {
  const [person, setPerson] = useState<Person | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<InvitationCreateRequest>({
    resolver: zodResolver(invitationCreateRequestSchema),
    defaultValues:
      by === 'EMAIL'
        ? { by, email: '', role: 'MEMBER' }
        : { by, userId: '', role: 'MEMBER' },
  });
  // Each form has one of the two fields, the errors of a union have neither
  const fieldErrors: { email?: FieldMessage; userId?: FieldMessage } = errors;

  const pick = (next: Person | null) => {
    setPerson(next);
    setValue('userId', next?.id ?? '', { shouldValidate: next !== null });
  };

  const submit = async (body: InvitationCreateRequest) => {
    try {
      await invite(body);
      toast.success(
        `Invitation sent to ${body.by === 'EMAIL' ? body.email : person?.name}.`,
      );
      onClose();
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'The invitation could not be sent.',
      );
    }
  };

  return (
    <form onSubmit={handleSubmit(submit)} className="space-y-5" noValidate>
      {by === 'EMAIL' ? (
        <div className="space-y-2">
          <Label htmlFor="invite-email">Email</Label>
          <Input
            id="invite-email"
            type="email"
            placeholder="colleague@university.edu.lb"
            aria-invalid={!!fieldErrors.email}
            {...register('email')}
          />
          {fieldErrors.email && (
            <p className="text-sm text-error">{fieldErrors.email.message}</p>
          )}
        </div>
      ) : (
        <PersonPicker
          person={person}
          onPick={pick}
          memberIds={memberIds}
          error={fieldErrors.userId?.message}
        />
      )}
      <div className="space-y-2">
        <Label htmlFor={`invite-role-${by}`}>Role</Label>
        <Controller
          control={control}
          name="role"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger
                id={`invite-role-${by}`}
                className="w-full rounded-[10px] px-5 data-[size=default]:h-14"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {membershipRoleSchema.options.map((role) => (
                  <SelectItem key={role} value={role}>
                    {roleLabel[role]}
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
          onClick={onClose}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting} className="rounded-full">
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />} Send
          invitation
        </Button>
      </DialogFooter>
    </form>
  );
}

type FieldMessage = { message?: string };

/** Finds a person by name in the directory; members are left out. */
function PersonPicker({
  person,
  onPick,
  memberIds,
  error,
}: {
  person: Person | null;
  onPick: (person: Person | null) => void;
  memberIds: string[];
  error: string | undefined;
}) {
  const [q, setQ] = useState('');
  const search = useDeferredValue(q.trim());
  const {
    researchers,
    isLoading,
    error: searchError,
    retry,
    hasMore,
    loadingMore,
    showMore,
  } = useResearchers({ q: search }, search.length > 1 && !person);
  const found = (researchers ?? []).filter((r) => !memberIds.includes(r.id));

  if (person) {
    return (
      <div className="space-y-2">
        <p className="text-sm font-medium">Person</p>
        <div className="flex items-center justify-between gap-3 rounded-[10px] border border-border px-5 py-3">
          <span className="truncate text-sm">{person.name}</span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => onPick(null)}
          >
            Change
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <Label htmlFor="invite-person">Person</Label>
      <Input
        id="invite-person"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search by name"
        autoComplete="off"
        aria-invalid={!!error}
      />
      {error && <p className="text-sm text-error">{error}</p>}
      {search.length > 1 &&
        (searchError ? (
          <div role="alert" className="flex items-center justify-between gap-3">
            <p className="text-sm text-error">The search did not work.</p>
            <Button type="button" size="sm" variant="outline" onClick={retry}>
              Try again
            </Button>
          </div>
        ) : (
          <>
            {found.length > 0 && (
              <ul className="max-h-60 divide-y divide-gray-200 overflow-y-auto rounded-[10px] border border-border">
                {found.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      className="w-full px-5 py-2.5 text-left hover:bg-muted"
                      onClick={() => onPick({ id: r.id, name: r.name })}
                    >
                      <span className="block truncate text-sm font-medium">
                        {r.name}
                      </span>
                      <span className="block truncate text-xs text-gray-600">
                        {r.headline}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {!found.length && !isLoading && (
              <p className="text-sm text-gray-600">
                {hasMore
                  ? 'The first people with that name are already members.'
                  : 'Nobody outside the club has that name. Invite them by email.'}
              </p>
            )}
            {hasMore && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={loadingMore}
                onClick={showMore}
              >
                {loadingMore && <Loader2 className="animate-spin" />}
                Show more people
              </Button>
            )}
          </>
        ))}
    </div>
  );
}
