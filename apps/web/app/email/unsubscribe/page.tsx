'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Loader2, MailX } from 'lucide-react';
import type { EmailUnsubscribeResponse } from '@repo/contracts';
import { ApiError, apiPost } from '@/lib/api';
import { EMAIL_CATEGORY_LABELS } from '@/lib/email-categories';
import { Button } from '@/components/ui/button';
import { Wordmark } from '@/components/brand';

const INVALID = 'This unsubscribe link is not valid.';

function UnsubscribeCard() {
  const token = useSearchParams().get('token');
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(token ? null : INVALID);

  const unsubscribe = async () => {
    if (!token) return;
    setPending(true);
    setError(null);
    try {
      const res = await apiPost<EmailUnsubscribeResponse>(
        `/email/unsubscribe?token=${encodeURIComponent(token)}`,
      );
      setDone(EMAIL_CATEGORY_LABELS[res.category]);
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : 'The request could not be sent.',
      );
    } finally {
      setPending(false);
    }
  };

  const settingsLink = (
    <Link
      href="/settings"
      className="text-sm font-medium text-primary-base hover:underline"
    >
      Email settings
    </Link>
  );

  return (
    <div className="w-full max-w-sm space-y-6 rounded-2xl border bg-card p-8">
      <MailX className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
      {done ? (
        <div className="space-y-4" role="status">
          <h1 className="text-3xl">Unsubscribed</h1>
          <p className="text-muted-foreground">
            You will no longer get {done.toLowerCase()} emails.
          </p>
          {settingsLink}
        </div>
      ) : error ? (
        <div className="space-y-4" role="alert">
          <h1 className="text-3xl">Unsubscribe</h1>
          <p className="text-error">{error}</p>
          {settingsLink}
        </div>
      ) : (
        <div className="space-y-4">
          <h1 className="text-3xl">Unsubscribe</h1>
          <p className="text-muted-foreground">
            Stop these emails? You can turn them back on in Settings.
          </p>
          <Button
            className="h-12 w-full rounded-2xl text-[15px] font-semibold"
            onClick={unsubscribe}
            disabled={pending}
          >
            {pending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Unsubscribing…
              </>
            ) : (
              'Unsubscribe'
            )}
          </Button>
        </div>
      )}
    </div>
  );
}

export default function UnsubscribePage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-8 bg-background px-6 py-12">
      <Wordmark />
      <Suspense>
        <UnsubscribeCard />
      </Suspense>
    </div>
  );
}
