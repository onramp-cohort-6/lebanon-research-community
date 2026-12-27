'use client';

import { useUser } from '@/hooks/use-auth';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeader } from '@/components/page-header';
import { Mark } from '@/components/provenance';
import { AvatarEditor } from '@/components/avatar-editor';
import { AffiliationEditor } from '@/components/affiliation-editor';
import { EmailSettings } from '@/components/email-settings';
import { InterestsEditor } from '@/components/interests-editor';

function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1 px-4 py-4 sm:grid-cols-[200px_1fr] sm:gap-6">
      <dt className="text-sm text-gray-600">{label}</dt>
      <dd className="text-sm text-ink">{children}</dd>
    </div>
  );
}

export default function SettingsPage() {
  const { user, isLoading } = useUser();
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Settings"
        title="Account"
        description="Your photo, institution, research interests, sign-in details and email choices. Editing the rest of your profile and connecting AI tools arrive in later milestones."
      />
      <section className="space-y-3">
        <h2 className="text-lg">Profile</h2>
        {isLoading || !user ? (
          <Skeleton className="h-24 rounded-lg" />
        ) : (
          <div className="divide-y divide-gray-200 rounded-3xl border border-border bg-card">
            <AvatarEditor user={user} />
            <AffiliationEditor user={user} />
            <InterestsEditor user={user} />
          </div>
        )}
      </section>
      <section className="space-y-3">
        <h2 className="text-lg">Sign-in</h2>
        {isLoading || !user ? (
          <Skeleton className="h-32 rounded-lg" />
        ) : (
          <dl className="divide-y divide-gray-200 rounded-3xl border border-border bg-card">
            <Row label="Name">{user.name}</Row>
            <Row label="Email">{user.email}</Row>
            <Row label="Sign-in method">Email link (no password)</Row>
          </dl>
        )}
      </section>
      <section className="space-y-3">
        <h2 className="text-lg">Email</h2>
        <EmailSettings />
      </section>
      <section className="space-y-3">
        <h2 className="text-lg">AI tools</h2>
        <div className="rounded-3xl border border-border bg-card p-4 text-sm text-gray-700">
          <Mark tone="neutral" className="mb-2">
            Planned
          </Mark>
          <p>
            Connect your own assistant, choose which workspaces it can read, and
            revoke clients at any time. Lab admins can block external tools for
            a whole workspace.
          </p>
        </div>
      </section>
    </div>
  );
}
