'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { useEmailPreferences } from '@/hooks/use-email-preferences';
import { EMAIL_CATEGORIES, type EmailChoices } from '@/lib/email-categories';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';

/** The three email choices in Settings. Each change saves at once. */
export function EmailSettings() {
  const { preferences, isLoading, save } = useEmailPreferences();
  // The value shown while a save is in flight, so the box answers the click
  const [pending, setPending] = useState<Partial<EmailChoices>>({});

  if (isLoading || !preferences)
    return <Skeleton className="h-40 rounded-lg" />;

  const change = async (key: keyof EmailChoices, value: boolean) => {
    setPending((p) => ({ ...p, [key]: value }));
    try {
      await save({
        notifications: preferences.notifications,
        clubUpdates: preferences.clubUpdates,
        news: preferences.news,
        [key]: value,
        source: 'SETTINGS',
      });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Could not save your choice.',
      );
    } finally {
      setPending((p) => ({ ...p, [key]: undefined }));
    }
  };

  // One save at a time: each sends all three values, so a second click during
  // a save would send the first box's old value and undo it
  const anySaving = Object.values(pending).some((v) => v !== undefined);

  return (
    <div className="space-y-2">
      <ul className="divide-y divide-gray-200 rounded-3xl border border-border bg-card">
        {EMAIL_CATEGORIES.map(({ key, label, description }) => {
          return (
            <li key={key} className="flex items-start gap-3 px-4 py-4">
              <Checkbox
                id={`email-${key}`}
                className="mt-0.5"
                checked={pending[key] ?? preferences[key]}
                disabled={anySaving}
                onCheckedChange={(on) => change(key, on === true)}
              />
              <div className="space-y-0.5">
                <Label htmlFor={`email-${key}`}>{label}</Label>
                <p className="text-sm text-gray-600">{description}</p>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-gray-600">
        Sign-in links and invitations to a club are always sent.
      </p>
    </div>
  );
}
