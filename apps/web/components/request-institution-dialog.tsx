'use client';

import { useState, type FormEvent } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Loader2, Send } from 'lucide-react';
import {
  institutionRequestCreateRequestSchema,
  organizationKindSchema,
  type InstitutionRequestCreateRequest,
} from '@repo/contracts';
import { useRequestInstitution } from '@/hooks/use-institutions';
import { ApiError } from '@/lib/api';
import { organizationKindLabel } from '@/lib/format';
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

const blankAsUndefined = (v: string) => v.trim() || undefined;

/**
 * "My institution isn't listed": sends it to the platform admin. It can sit
 * inside another form: its submit never reaches that one.
 */
export function RequestInstitutionDialog() {
  const [open, setOpen] = useState(false);
  const requestInstitution = useRequestInstitution();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<InstitutionRequestCreateRequest>({
    resolver: zodResolver(institutionRequestCreateRequestSchema),
    defaultValues: { name: '', shortName: '', kind: 'UNIVERSITY' },
  });

  const send = async (body: InstitutionRequestCreateRequest) => {
    try {
      const sent = await requestInstitution(body);
      toast.success(`${sent.name} sent. A platform admin will review it.`);
      reset();
      setOpen(false);
    } catch (e) {
      toast.error(
        e instanceof ApiError
          ? e.message
          : 'The request was not sent. Try again.',
      );
    }
  };

  // The dialog is a portal, but React still bubbles its submit to the forms
  // around the component
  const submit = (event: FormEvent) => {
    event.stopPropagation();
    void handleSubmit(send)(event);
  };

  return (
    <Dialog
      open={open}
      // Stays open while sending: a late answer must not clear a newer draft
      onOpenChange={(next) => !isSubmitting && setOpen(next)}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          className="text-[13px] font-semibold text-cedar-700 hover:underline"
        >
          My institution isn&apos;t listed
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">
              Request an institution
            </DialogTitle>
            <DialogDescription>
              A platform admin checks it before it appears in the list, so
              choose &ldquo;None for now&rdquo; until then. If it is approved,
              you become its first admin.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="req-name">Full name</Label>
            <Input
              id="req-name"
              aria-invalid={!!errors.name}
              {...register('name')}
            />
            {errors.name && (
              <p className="text-sm text-error">{errors.name.message}</p>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="req-short">Short name</Label>
              <Input
                id="req-short"
                placeholder="AUB"
                aria-invalid={!!errors.shortName}
                {...register('shortName')}
              />
              {errors.shortName && (
                <p className="text-sm text-error">{errors.shortName.message}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="req-kind">Kind</Label>
              <select
                id="req-kind"
                className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm"
                {...register('kind')}
              >
                {organizationKindSchema.options.map((k) => (
                  <option key={k} value={k}>
                    {organizationKindLabel[k]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="req-city">City (optional)</Label>
            <Input
              id="req-city"
              aria-invalid={!!errors.city}
              {...register('city', { setValueAs: blankAsUndefined })}
            />
            {errors.city && (
              <p className="text-sm text-error">{errors.city.message}</p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="req-website">Website (optional)</Label>
            <Input
              id="req-website"
              type="url"
              placeholder="https://"
              aria-invalid={!!errors.website}
              {...register('website', { setValueAs: blankAsUndefined })}
            />
            {errors.website && (
              <p className="text-sm text-error">{errors.website.message}</p>
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Send request
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
