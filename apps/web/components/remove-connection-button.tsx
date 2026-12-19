'use client';

import { useState } from 'react';
import { Loader2, UserMinus } from 'lucide-react';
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

/**
 * "Remove" for a connection, asked twice: ending a connection is quiet (the
 * other person is not told) but cannot be undone from here (task-66).
 * `onConfirm` reports its own errors; the dialog closes once it settles.
 */
export function RemoveConnectionButton({
  name,
  disabled,
  size,
  onConfirm,
}: {
  name: string;
  disabled?: boolean;
  size?: 'sm' | 'default';
  onConfirm: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);

  const confirm = async () => {
    setPending(true);
    try {
      await onConfirm();
      setOpen(false);
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size={size}
          className="rounded-full"
          disabled={disabled}
        >
          <UserMinus className="h-4 w-4" /> Remove
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Remove {name} from your connections?</DialogTitle>
          <DialogDescription>
            They won&apos;t be notified. Either of you can ask to connect again
            later.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => setOpen(false)}
          >
            Cancel
          </Button>
          <Button variant="destructive" disabled={pending} onClick={confirm}>
            {pending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <UserMinus className="h-4 w-4" />
            )}
            Remove
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
