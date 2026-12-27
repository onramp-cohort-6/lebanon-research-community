'use client';

import { useEffect, useRef, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { Loader2, CheckCircle2, XCircle } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { ApiError } from '@/lib/api';
import { returnTo } from '@/lib/return-to';
import { Button } from '@/components/ui/button';

type VerifyStatus = 'loading' | 'success' | 'error';

function VerifyContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { verifyMagicLink } = useAuth();
  const [status, setStatus] = useState<VerifyStatus>('loading');
  const [errorMessage, setErrorMessage] = useState<string>('');
  // The link itself may still work: the server failed or did not answer
  const [canRetry, setCanRetry] = useState(false);
  const verifiedToken = useRef<string | null>(null);

  useEffect(() => {
    const token = searchParams.get('token');

    if (!token) {
      setStatus('error');
      setErrorMessage(
        'This sign-in link is incomplete. Open it from the email again.',
      );
      return;
    }

    // Links are single-use, and React Strict Mode runs effects twice in dev
    if (verifiedToken.current === token) return;
    verifiedToken.current = token;

    const verify = async () => {
      try {
        const { user } = await verifyMagicLink({ token });
        setStatus('success');
        toast.success(user.onboarded ? 'Signed in' : 'Account created');
        // Small delay to show success state before redirecting
        setTimeout(() => {
          router.replace(user.onboarded ? (returnTo() ?? '/home') : '/welcome');
        }, 1000);
      } catch (error) {
        setStatus('error');
        setCanRetry(!(error instanceof ApiError) || error.status >= 500);
        if (error instanceof ApiError) {
          setErrorMessage(error.message);
          toast.error(error.message);
        } else {
          setErrorMessage('The server did not answer.');
          toast.error('The server did not answer.');
        }
      }
    };

    verify();
  }, [searchParams, verifyMagicLink, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="text-center">
        {status === 'loading' && (
          <>
            <Loader2 className="mx-auto h-12 w-12 animate-spin text-primary-base" />
            <h1 className="mt-4 text-xl font-semibold text-foreground">
              Signing you in…
            </h1>
          </>
        )}

        {status === 'success' && (
          <>
            <CheckCircle2 className="mx-auto h-12 w-12 text-primary-base" />
            <h1 className="mt-4 text-xl font-semibold text-foreground">
              You are signed in
            </h1>
          </>
        )}

        {status === 'error' && (
          <>
            <XCircle className="mx-auto h-12 w-12 text-destructive" />
            <h1 className="mt-4 text-xl font-semibold text-foreground">
              You could not be signed in
            </h1>
            <p className="mt-2 text-muted-foreground">{errorMessage}</p>
            <div className="mt-4 flex items-center justify-center gap-4">
              {canRetry && (
                <Button onClick={() => window.location.reload()}>
                  Try again
                </Button>
              )}
              <a href="/login" className="text-primary-base hover:underline">
                Get a new sign-in link
              </a>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function VerifyPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background">
          <Loader2 className="h-12 w-12 animate-spin text-primary-base" />
        </div>
      }
    >
      <VerifyContent />
    </Suspense>
  );
}
