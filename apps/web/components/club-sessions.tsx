'use client';

import { Pencil, Plus } from 'lucide-react';
import { useSessions } from '@/hooks/use-sessions';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { SessionFormDialog } from '@/components/session-form-dialog';
import { SessionItem } from '@/components/session-item';
import { ErrorPanel, StatePanel } from '@/components/state-panel';
import { SessionPrepDialog } from '@/components/ai/session-prep-dialog';

/** A club's upcoming sessions; moderators and admins also schedule and edit. */
export function ClubSessions({
  workspaceId,
  canManage,
}: {
  workspaceId: string;
  canManage: boolean;
}) {
  const { sessions, error, isLoading } = useSessions(workspaceId);
  if (error) return <ErrorPanel error={error} />;
  if (isLoading) return <Skeleton className="h-32 rounded-lg" />;
  return (
    <div className="space-y-4">
      {canManage && (
        <div className="flex justify-end">
          <SessionFormDialog workspaceId={workspaceId}>
            <Button className="rounded-full">
              <Plus className="h-4 w-4" /> Schedule a session
            </Button>
          </SessionFormDialog>
        </div>
      )}
      {sessions?.length ? (
        <ul className="divide-y divide-gray-200 rounded-3xl border border-border bg-card px-4">
          {sessions.map((s) => (
            <SessionItem
              key={s.id}
              session={s}
              showWorkspace={false}
              action={
                <div className="flex flex-col items-end gap-2 sm:flex-row sm:items-center">
                  {canManage && (
                    <SessionFormDialog workspaceId={workspaceId} session={s}>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="rounded-full"
                        aria-label={`Edit “${s.title}”`}
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </Button>
                    </SessionFormDialog>
                  )}
                  <SessionPrepDialog
                    workspaceId={workspaceId}
                    sessionId={s.id}
                    title={s.title}
                  />
                </div>
              }
            />
          ))}
        </ul>
      ) : (
        <StatePanel title="No sessions scheduled">
          {canManage
            ? 'Schedule the first one for your members.'
            : 'A moderator will schedule the next one.'}
        </StatePanel>
      )}
    </div>
  );
}
