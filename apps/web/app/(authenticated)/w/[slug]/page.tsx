'use client';

import Link from 'next/link';
import { use, useState } from 'react';
import { useWorkspaceBySlug } from '@/hooks/use-workspaces';
import { useWorkspacePapers } from '@/hooks/use-papers';
import { useTopicName } from '@/hooks/use-feed';
import { useMembers } from '@/hooks/use-members';
import { useUser } from '@/hooks/use-auth';
import { kindLabel, roleLabel } from '@/lib/format';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader } from '@/components/page-header';
import { PaperRow } from '@/components/paper-row';
import { ClubSessions } from '@/components/club-sessions';
import { Invitations } from '@/components/members/invitations';
import { JoinRequestQueue } from '@/components/members/join-request-queue';
import { MemberList } from '@/components/members/member-list';
import { AddPaperDialog } from '@/components/add-paper-dialog';
import { LibrarySearch } from '@/components/library-search';
import { ErrorPanel, StatePanel } from '@/components/state-panel';

function Library({
  workspaceId,
  canAdd,
}: {
  workspaceId: string;
  canAdd: boolean;
}) {
  const { papers, error, isLoading, addPaper } =
    useWorkspacePapers(workspaceId);
  const topicName = useTopicName();
  const [chosen, setChosen] = useState('all');
  // A failed refresh (the list polls while a paper is indexing) keeps the list
  if (error && !papers) return <ErrorPanel error={error} />;
  if (isLoading) return <Skeleton className="h-64 rounded-lg" />;
  // The list comes whole, so the filter offers only the topics that are in it
  const topics = [...new Set(papers?.flatMap((p) => p.topics))].sort();
  const topic = topics.includes(chosen) ? chosen : 'all';
  const shown = papers?.filter(
    (p) => topic === 'all' || p.topics.includes(topic),
  );
  return (
    <div className="space-y-4">
      {canAdd && (
        <div className="flex justify-end">
          <AddPaperDialog workspaceId={workspaceId} onAdd={addPaper} />
        </div>
      )}
      {papers?.length ? (
        <LibrarySearch workspaceId={workspaceId}>
          {topics.length > 0 && (
            <Select value={topic} onValueChange={setChosen}>
              <SelectTrigger
                className="w-full bg-card shadow-none sm:w-56"
                aria-label="Topic"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All topics</SelectItem>
                {topics.map((slug) => (
                  <SelectItem key={slug} value={slug}>
                    {topicName(slug)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <ul className="divide-y divide-gray-200 overflow-hidden rounded-3xl border border-border bg-card">
            {shown?.map((p) => (
              <PaperRow key={p.id} paper={p} />
            ))}
          </ul>
        </LibrarySearch>
      ) : (
        <StatePanel title="No papers yet">
          {canAdd
            ? 'Add a paper by arXiv ID, by DOI or as a PDF to start the library.'
            : 'An admin or a moderator adds the papers. See the Sessions tab for what is planned.'}
        </StatePanel>
      )}
    </div>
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
      {isAdmin && (
        <Invitations
          workspaceId={workspaceId}
          memberIds={members.map((m) => m.user.id)}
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

const TABS = ['library', 'sessions', 'members'] as const;

export default function WorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { slug } = use(params);
  // A notification links straight to a tab (?tab=members)
  const { tab } = use(searchParams);
  const initialTab = TABS.includes(tab as (typeof TABS)[number])
    ? (tab as string)
    : 'library';
  const { workspace, isLoading, error, notFound } = useWorkspaceBySlug(slug);

  if (error && !workspace) return <ErrorPanel error={error} />;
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

  const isModerator = workspace.role !== 'MEMBER';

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
      <Tabs defaultValue={initialTab}>
        <TabsList className="mb-4 bg-muted">
          <TabsTrigger value="library">Library</TabsTrigger>
          <TabsTrigger value="sessions">Sessions</TabsTrigger>
          <TabsTrigger value="members">Members</TabsTrigger>
        </TabsList>
        <TabsContent value="library">
          <Library workspaceId={workspace.id} canAdd={isModerator} />
        </TabsContent>
        <TabsContent value="sessions">
          <ClubSessions workspaceId={workspace.id} canManage={isModerator} />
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
