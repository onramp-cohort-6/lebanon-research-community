'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { useUser } from '@/hooks/use-auth';
import { useEmailPreferences } from '@/hooks/use-email-preferences';
import { EMAIL_CATEGORIES, type EmailChoices } from '@/lib/email-categories';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';

const NONE: EmailChoices = {
  notifications: false,
  clubUpdates: false,
  news: false,
};

/**
 * Asks once, after onboarding, which emails the person wants. Everything starts
 * off. The server decides when to ask again ("Not now" waits 60 days).
 */
export function EmailConsentPrompt() {
  const { user } = useUser();
  const { preferences, save, dismiss, markShown } = useEmailPreferences();
  const [choices, setChoices] = useState<EmailChoices>(NONE);
  const [busy, setBusy] = useState(false);
  const showing = Boolean(user?.onboarded && preferences?.askNow);
  const recorded = useRef(false);

  // Showing it counts as asking: ignored and reloaded, it waits 60 days
  useEffect(() => {
    if (!showing || recorded.current) return;
    recorded.current = true;
    markShown().catch(() => {
      // Not critical: the card still works, and the next visit records it
      recorded.current = false;
    });
  }, [showing, markShown]);

  if (!showing) return null;

  const run = async (action: () => Promise<unknown>, onDone?: () => void) => {
    setBusy(true);
    try {
      await action();
      onDone?.();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Could not save your choices.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-labelledby="email-consent-title"
      className="fixed right-4 bottom-20 z-40 w-[min(92vw,380px)] space-y-4 rounded-3xl border border-border bg-card p-5 shadow-lg md:bottom-4"
    >
      <div className="space-y-1">
        <h2
          id="email-consent-title"
          className="flex items-center gap-2 text-base font-semibold"
        >
          <Mail className="size-4 text-primary-base" aria-hidden />
          Stay in the loop by email?
        </h2>
        <p className="text-sm text-gray-600">
          Choose what we may send you. You can change this anytime in Settings.
        </p>
      </div>
      <ul className="space-y-3">
        {EMAIL_CATEGORIES.map(({ key, label, description }) => (
          <li key={key} className="flex items-start gap-3">
            <Checkbox
              id={`consent-${key}`}
              className="mt-0.5"
              checked={choices[key]}
              disabled={busy}
              onCheckedChange={(on) =>
                setChoices((c) => ({ ...c, [key]: on === true }))
              }
            />
            <div className="space-y-0.5">
              <Label htmlFor={`consent-${key}`}>{label}</Label>
              <p className="text-xs text-gray-600">{description}</p>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" disabled={busy} onClick={() => run(dismiss)}>
          Not now
        </Button>
        <Button
          disabled={busy}
          onClick={() =>
            run(
              () => save({ ...choices, source: 'POPOVER' }),
              () => {
                if (Object.values(choices).some(Boolean)) {
                  toast.success('Email preferences saved.');
                }
              },
            )
          }
        >
          {busy && <Loader2 className="animate-spin" aria-hidden />}
          Save choices
        </Button>
      </div>
    </div>
  );
}
