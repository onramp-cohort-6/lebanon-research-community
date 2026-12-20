'use client';

import Link from 'next/link';
import { use } from 'react';
import { useWorkspaceBySlug } from '@/hooks/use-workspaces';
import { useWorkspacePapers } from '@/hooks/use-papers';
import { useSessions } from '@/hooks/use-sessions';
import { useMembers } from '@/hooks/use-members';
import { useUser } from '@/hooks/use-auth';
import { kindLabel, roleLabel } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader } from '@/components/page-header';
import { PaperRow } from '@/components/paper-row';
import { SessionItem } from '@/components/session-item';
import { JoinRequestQueue } from '@/components/members/join-request-queue';
import { MemberList } from '@/components/members/member-list';
import { AddPaperDialog } from '@/components/add-paper-dialog';
import { ErrorPanel, StatePanel } from '@/components/state-panel';
import { SessionPrepDialog } from '@/components/ai/session-prep-dialog';
import { LibraryAsk } from '@/components/ai/library-ask';

function Library({
  workspaceId,
  canAdd,
}: {
  workspaceId: string;
  canAdd: boolean;
}) {
  const { papers, error, isLoading, addPaper } =
    useWorkspacePapers(workspaceId);
  if (error) return <ErrorPanel error={error} />;
  if (isLoading) return <Skeleton className="h-64 rounded-lg" />;
  return (
    <div className="space-y-4">
      {canAdd && (
        <div className="flex justify-end">
          <AddPaperDialog workspaceId={workspaceId} onAdd={addPaper} />
        </div>
      )}
      {papers?.length ? (
        <ul className="divide-y divide-gray-200 overflow-hidden rounded-3xl border border-border bg-card">
          {papers.map((p) => (
            <PaperRow key={p.id} paper={p} />
          ))}
        </ul>
      ) : (
        <StatePanel title="No papers yet">
          {canAdd
            ? 'Add a paper by arXiv ID or DOI to start the library.'
            : 'A moderator will add the first paper.'}
        </StatePanel>
      )}
    </div>
  );
}

function Sessions({ workspaceId }: { workspaceId: string }) {
  const { sessions, error, isLoading } = useSessions(workspaceId);
  if (error) return <ErrorPanel error={error} />;
  if (isLoading) return <Skeleton className="h-32 rounded-lg" />;
  return sessions?.length ? (
    <ul className="divide-y divide-gray-200 rounded-3xl border border-border bg-card px-4">
      {sessions.map((s) => (
        <SessionItem
          key={s.id}
          session={s}
          showWorkspace={false}
          action={
            <SessionPrepDialog
              workspaceId={workspaceId}
              sessionId={s.id}
              title={s.title}
            />
          }
        />
      ))}
    </ul>
  ) : (
    <StatePanel title="No sessions scheduled" />
  );
}

function Members({
  workspaceId,
  workspaceName,
  isAdmin,
}: {
  workspaceId: string;
  workspaceName: string;
  isAdmin: boolean;
}) {
  const { members, joinRequests, error, isLoading, review, changeRole, undo } =
    useMembers(workspaceId);
  const { user } = useUser();
  if (error) return <ErrorPanel error={error} />;
  if (isLoading || !members) return <Skeleton className="h-48 rounded-lg" />;
  return (
    <div className="space-y-5">
      {isAdmin && (
        <JoinRequestQueue
          joinRequests={joinRequests ?? []}
          review={review}
          undo={undo}
        />
      )}
      <MemberList
        members={members}
        viewerId={user?.id}
        isAdmin={isAdmin}
        clubName={workspaceName}
        changeRole={changeRole}
      />
    </div>
  );
}

export default function WorkspacePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const { workspace, isLoading, error, notFound } = useWorkspaceBySlug(slug);

  if (error) return <ErrorPanel error={error} />;
  if (notFound) {
    return (
      <StatePanel
        kind="error"
        title="Workspace not found"
        action={
          <Button asChild size="sm">
            <Link href="/clubs">Browse clubs</Link>
          </Button>
        }
      >
        It does not exist, or you are not a member. Workspace contents are
        visible to members only.
      </StatePanel>
    );
  }
  if (isLoading || !workspace) return <Skeleton className="h-80 rounded-lg" />;

  const canAdd = workspace.role !== 'MEMBER';

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={
          <span className="flex items-center gap-1.5">
            {kindLabel[workspace.kind]} workspace · {roleLabel[workspace.role]}
          </span>
        }
        title={workspace.name}
        actions={
          <Button asChild variant="outline" className="bg-card">
            <Link href={`/clubs/${workspace.slug}`}>Public page</Link>
          </Button>
        }
      />
      <Tabs defaultValue="library">
        <TabsList className="mb-4 bg-muted">
          <TabsTrigger value="library">Library</TabsTrigger>
          <TabsTrigger value="ask">Ask AI</TabsTrigger>
          <TabsTrigger value="sessions">Sessions</TabsTrigger>
          <TabsTrigger value="members">Members</TabsTrigger>
        </TabsList>
        <TabsContent value="library">
          <Library workspaceId={workspace.id} canAdd={canAdd} />
        </TabsContent>
        <TabsContent value="ask">
          <LibraryAsk
            workspaceId={workspace.id}
            workspaceSlug={workspace.slug}
          />
        </TabsContent>
        <TabsContent value="sessions">
          <Sessions workspaceId={workspace.id} />
        </TabsContent>
        <TabsContent value="members">
          <Members
            workspaceId={workspace.id}
            workspaceName={workspace.name}
            isAdmin={workspace.role === 'ADMIN'}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
