'use client';

import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { Loader2, MailOpen } from 'lucide-react';
import { useAuth, useUser } from '@/hooks/use-auth';
import { useInvitation } from '@/hooks/use-invitations';
import { ApiError } from '@/lib/api';
import { formatDate, kindLabel, roleLabel } from '@/lib/format';
import { clearReturnTo, rememberReturnTo } from '@/lib/return-to';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Wordmark } from '@/components/brand';
import { ErrorPanel, StatePanel } from '@/components/state-panel';

/**
 * Where an emailed invitation opens (task-14). Signed out, it asks to sign in
 * and is remembered, so signing in (or creating the account) comes back here.
 */
function AcceptInvitation() {
  const router = useRouter();
  const token = useSearchParams().get('token');
  const { user, isLoading, error: userError } = useUser();
  const { logout } = useAuth();
  const { invitation, error, accept } = useInvitation(
    token,
    user?.onboarded ? user.id : null,
  );
  const [accepting, setAccepting] = useState(false);
  const here = `/invitations/accept?token=${encodeURIComponent(token ?? '')}`;

  useEffect(() => {
    if (!user || !token) return; // a broken link is not worth coming back to
    if (user.onboarded) {
      clearReturnTo();
    } else {
      rememberReturnTo(here);
      router.replace('/welcome');
    }
  }, [user, token, here, router]);

  const signIn = () => {
    rememberReturnTo(here);
    router.push('/login');
  };
  const switchAccount = async () => {
    try {
      await logout();
      signIn();
    } catch {
      toast.error('You could not be signed out. Try again.');
    }
  };
  const join = async () => {
    setAccepting(true);
    try {
      const club = await accept();
      toast.success(`Welcome to ${club.name}.`);
      router.replace(`/w/${club.slug}`);
    } catch (e) {
      toast.error(
        e instanceof ApiError
          ? e.message
          : 'The invitation did not go through.',
      );
      setAccepting(false);
    }
  };

  if (!token) {
    return (
      <StatePanel kind="error" title="This invitation link is broken">
        Open the link from the email again, or ask an admin of the club for a
        new one.
      </StatePanel>
    );
  }
  if (userError && userError.status !== 401) {
    return <ErrorPanel error={userError} />;
  }
  if (!isLoading && !user) {
    return (
      <StatePanel
        title="You have been invited to CedarScholar"
        action={<Button onClick={signIn}>Sign in to see it</Button>}
      >
        Sign in with the email address the invitation was sent to. If you are
        new here, signing in creates your account.
      </StatePanel>
    );
  }
  if (error) {
    return (
      <StatePanel
        kind="error"
        title="This invitation cannot be used"
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild size="sm">
              <Link href="/home">Go to your home page</Link>
            </Button>
            {error.status === 404 && (
              <Button size="sm" variant="outline" onClick={switchAccount}>
                Use another account
              </Button>
            )}
          </div>
        }
      >
        {error.message}
        {error.status === 404 && ` You are signed in as ${user?.email}.`}
      </StatePanel>
    );
  }
  if (!invitation) return <Skeleton className="h-72 rounded-3xl" />;

  const { workspace, role, invitedBy, expiresAt } = invitation;
  return (
    <div className="animate-rise-in space-y-5 rounded-3xl border border-border bg-card p-6 text-center sm:p-8">
      <MailOpen className="mx-auto h-8 w-8 text-cedar-700" aria-hidden />
      <div className="space-y-2">
        <p className="eyebrow">{kindLabel[workspace.kind]} invitation</p>
        <h1 className="text-3xl">{workspace.name}</h1>
        <p className="text-muted-foreground">
          {invitedBy ?? 'An admin'} invited you to join as{' '}
          <span className="font-semibold text-foreground">
            {roleLabel[role]}
          </span>
          . The invitation is open until {formatDate(expiresAt)}.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={join} disabled={accepting}>
          {accepting && <Loader2 className="animate-spin" />}
          Accept and join
        </Button>
        <Button asChild variant="outline">
          <Link href={`/clubs/${workspace.slug}`}>
            See the {kindLabel[workspace.kind].toLowerCase()} first
          </Link>
        </Button>
      </div>
    </div>
  );
}

export default function AcceptInvitationPage() {
  return (
    <div className="min-h-dvh bg-background">
      <header className="mx-auto max-w-xl px-6 py-5">
        <Wordmark />
      </header>
      <main className="mx-auto max-w-xl px-6 pt-10 pb-16">
        <Suspense fallback={<Skeleton className="h-72 rounded-3xl" />}>
          <AcceptInvitation />
        </Suspense>
      </main>
    </div>
  );
}
