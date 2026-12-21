'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { UserPlus, X } from 'lucide-react';
import type { InvitationListResponse } from '@repo/contracts';
import { useInvitations } from '@/hooks/use-invitations';
import { ApiError } from '@/lib/api';
import { formatDate, roleLabel } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { InviteDialog } from '@/components/members/invite-dialog';
import { ErrorPanel } from '@/components/state-panel';

type Invitation = InvitationListResponse['invitations'][number];

/** The admin's open invitations, and the form that sends one (task-14). */
export function Invitations({
  workspaceId,
  memberIds,
}: {
  workspaceId: string;
  memberIds: string[];
}) {
  const { invitations, error, isLoading, invite, withdraw } =
    useInvitations(workspaceId);
  const [busyId, setBusyId] = useState<string | null>(null);

  const withdrawOne = async (id: string, name: string) => {
    setBusyId(id);
    try {
      await withdraw(id);
      toast.success(`Invitation to ${name} withdrawn.`);
    } catch (e) {
      toast.error(
        e instanceof ApiError
          ? e.message
          : 'The invitation could not be withdrawn.',
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-lg">
          Invitations{' '}
          {invitations && (
            <span className="font-sans text-sm font-normal text-gray-500">
              ({invitations.length})
            </span>
          )}
        </h2>
        <InviteDialog memberIds={memberIds} invite={invite}>
          <Button size="sm">
            <UserPlus />
            Invite someone
          </Button>
        </InviteDialog>
      </div>
      {error ? (
        <ErrorPanel error={error} />
      ) : isLoading || !invitations ? (
        <Skeleton className="h-16 rounded-3xl" />
      ) : invitations.length ? (
        <ul className="divide-y divide-gray-200 rounded-3xl border border-border bg-card">
          {invitations.map((i: Invitation) => {
            const name = i.user?.name || i.email || 'Someone';
            return (
              <li key={i.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">
                    {name}
                  </p>
                  <p className="text-xs text-gray-500">
                    Invited as {roleLabel[i.role]} · expires{' '}
                    {formatDate(i.expiresAt)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="bg-card"
                  aria-label={`Withdraw the invitation to ${name}`}
                  disabled={busyId !== null}
                  onClick={() => withdrawOne(i.id, name)}
                >
                  <X />
                  Withdraw
                </Button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-gray-600">
          No invitations waiting for an answer.
        </p>
      )}
    </section>
  );
}
