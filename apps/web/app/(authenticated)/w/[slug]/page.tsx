'use client';

import Link from 'next/link';
import { use } from 'react';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api';
import { useWorkspaceBySlug } from '@/hooks/use-workspaces';
import { useWorkspacePapers } from '@/hooks/use-papers';
import { useSessions } from '@/hooks/use-sessions';
import { useMembers } from '@/hooks/use-members';
import { formatDate, kindLabel, roleLabel } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader } from '@/components/page-header';
import { PaperRow } from '@/components/paper-row';
import { SessionItem } from '@/components/session-item';
import { ResearcherAvatar } from '@/components/researcher-avatar';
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
          <AddPaperDialog onAdd={addPaper} />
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
    <ul className="divide-y divide-gray-200 rounded-3xl border border-border bg-card px-5">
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
  isAdmin,
}: {
  workspaceId: string;
  isAdmin: boolean;
}) {
  const { members, joinRequests, error, isLoading, review } =
    useMembers(workspaceId);
  const decide = async (
    id: string,
    name: string,
    decision: 'APPROVE' | 'REJECT',
  ) => {
    try {
      await review(id, { decision });
      toast.success(
        decision === 'APPROVE'
          ? `${name} is now a member.`
          : `Request from ${name} declined.`,
      );
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'The request could not be updated.',
      );
    }
  };
  if (error) return <ErrorPanel error={error} />;
  if (isLoading) return <Skeleton className="h-48 rounded-lg" />;
  return (
    <div className="space-y-8">
      {isAdmin && (
        <section>
          <h2 className="mb-3 text-lg">
            Join requests{' '}
            <span className="font-sans text-sm font-normal text-gray-500">
              ({joinRequests?.length ?? 0})
            </span>
          </h2>
          {joinRequests?.length ? (
            <ul className="space-y-3">
              {joinRequests.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-4 sm:flex-row sm:items-start"
                >
                  <ResearcherAvatar name={r.user.name} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <Link
                      href={`/community/${r.user.id}`}
                      className="font-medium text-ink hover:text-cedar-800"
                    >
                      {r.user.name}
                    </Link>
                    <p className="text-sm text-gray-600">{r.user.headline}</p>
                    <p className="text-xs text-gray-500">
                      {r.verifiedAchievementCount} verified achievements ·{' '}
                      {r.mutualConnectionCount} mutual connections ·{' '}
                      {formatDate(r.createdAt)}
                    </p>
                    {r.message && (
                      <p className="mt-2 border-l-2 border-cedar-300 pl-3 text-sm text-gray-700">
                        {r.message}
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="bg-card"
                      onClick={() => decide(r.id, r.user.name, 'REJECT')}
                    >
                      Decline
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => decide(r.id, r.user.name, 'APPROVE')}
                    >
                      Approve
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-gray-600">No pending requests.</p>
          )}
        </section>
      )}
      <section>
        <h2 className="mb-3 text-lg">Members</h2>
        <ul className="divide-y divide-gray-200 rounded-3xl border border-border bg-card">
          {members?.map((m) => (
            <li key={m.user.id} className="flex items-center gap-3 px-4 py-3">
              <ResearcherAvatar name={m.user.name} size="sm" />
              <div className="min-w-0 flex-1">
                <Link
                  href={`/community/${m.user.id}`}
                  className="block truncate text-sm font-medium text-ink hover:text-cedar-800"
                >
                  {m.user.name}
                </Link>
                <p className="truncate text-xs text-gray-600">
                  {m.user.headline}
                </p>
              </div>
              <span className="eyebrow">{roleLabel[m.role]}</span>
            </li>
          ))}
        </ul>
      </section>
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
  const showMembers = workspace.kind !== 'PERSONAL';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          <span className="flex items-center gap-1.5">
            {kindLabel[workspace.kind]} workspace · {roleLabel[workspace.role]}
          </span>
        }
        title={workspace.name}
        actions={
          workspace.kind !== 'PERSONAL' && (
            <Button asChild variant="outline" className="bg-card">
              <Link href={`/clubs/${workspace.slug}`}>Public page</Link>
            </Button>
          )
        }
      />
      <Tabs defaultValue="library">
        <TabsList className="mb-4 bg-muted">
          <TabsTrigger value="library">Library</TabsTrigger>
          <TabsTrigger value="ask">Ask AI</TabsTrigger>
          {workspace.kind !== 'PERSONAL' && (
            <TabsTrigger value="sessions">Sessions</TabsTrigger>
          )}
          {showMembers && <TabsTrigger value="members">Members</TabsTrigger>}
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
        {showMembers && (
          <TabsContent value="members">
            <Members
              workspaceId={workspace.id}
              isAdmin={workspace.role === 'ADMIN'}
            />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
