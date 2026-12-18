'use client';

import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { Check, Info, Loader2, Undo2, Users, X } from 'lucide-react';
import type { ConnectionPersonResponse } from '@repo/contracts';
import { useUser } from '@/hooks/use-auth';
import {
  useConnectionActions,
  useConnectionRequests,
  useConnections,
  type ConnectionAction,
} from '@/hooks/use-connections';
import { ApiError } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeader } from '@/components/page-header';
import { RailSection, SideRail } from '@/components/side-rail';
import { ErrorPanel, StatePanel } from '@/components/state-panel';
import { ConnectionPersonRow, Pager } from '@/components/connection-person-row';

type Tab = 'received' | 'sent' | 'connections';
const TABS: { value: Tab; label: string }[] = [
  { value: 'received', label: 'Received' },
  { value: 'sent', label: 'Sent' },
  { value: 'connections', label: 'My connections' },
];

const DONE: Record<Exclude<ConnectionAction, 'connect'>, string> = {
  accept: 'You are now connected with',
  decline: 'Declined the request from',
  withdraw: 'Withdrew your request to',
};

const EMPTY: Record<Tab, { title: string; body: React.ReactNode }> = {
  received: {
    title: 'No requests waiting',
    body: 'When someone asks to connect with you, the request appears here.',
  },
  sent: {
    title: 'No requests sent',
    body: (
      <>
        Find people in the <Link href="/community">directory</Link> and ask to
        connect from their profile.
      </>
    ),
  },
  connections: {
    title: 'No connections yet',
    body: (
      <>
        Browse the <Link href="/community">directory</Link> to find researchers
        you know or work with.
      </>
    ),
  },
};

function List({
  tab,
  page,
  onPage,
  busyId,
  onAct,
}: {
  tab: Tab;
  page: number;
  onPage: (page: number) => void;
  busyId: string | null;
  onAct: (p: ConnectionPersonResponse, action: ConnectionAction) => void;
}) {
  const { user } = useUser();
  const requests = useConnectionRequests({
    direction: tab === 'sent' ? 'SENT' : 'RECEIVED',
    page: tab === 'connections' || page === 1 ? undefined : page,
  });
  const mine = useConnections(
    tab === 'connections' ? user?.id : undefined,
    page,
  );
  const { data, error, isLoading } = tab === 'connections' ? mine : requests;

  if (error) return <ErrorPanel error={error} />;
  if ((isLoading || (tab === 'connections' && !user)) && !data)
    return (
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
    );
  // The last person on a later page was answered: offer the first page
  if (!data?.items.length && page > 1)
    return (
      <StatePanel
        title="Nothing left on this page"
        action={
          <Button
            variant="outline"
            className="rounded-full bg-card"
            onClick={() => onPage(1)}
          >
            Go to the first page
          </Button>
        }
      />
    );
  if (!data?.items.length)
    return (
      <StatePanel title={EMPTY[tab].title}>
        <span className="[&_a]:text-cedar-700 [&_a]:hover:underline">
          {EMPTY[tab].body}
        </span>
      </StatePanel>
    );

  const spinner = (p: ConnectionPersonResponse, Icon: typeof Check) =>
    busyId === p.researcher.id ? (
      <Loader2 className="h-4 w-4 animate-spin" />
    ) : (
      <Icon className="h-4 w-4" />
    );

  return (
    <>
      <ul className="space-y-3">
        {data.items.map((p) => {
          const busy = busyId !== null;
          return (
            <ConnectionPersonRow
              key={p.researcher.id}
              person={p}
              meta={
                tab === 'received'
                  ? `Asked ${timeAgo(p.since)}`
                  : tab === 'sent'
                    ? `Sent ${timeAgo(p.since)}`
                    : `Connected ${timeAgo(p.since)}`
              }
              actions={
                tab === 'received' ? (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      className="rounded-full bg-card"
                      disabled={busy}
                      onClick={() => onAct(p, 'decline')}
                    >
                      <X className="h-4 w-4" /> Decline
                    </Button>
                    <Button
                      size="sm"
                      className="rounded-full"
                      disabled={busy}
                      onClick={() => onAct(p, 'accept')}
                    >
                      {spinner(p, Check)} Accept
                    </Button>
                  </>
                ) : tab === 'sent' ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-full bg-card"
                    disabled={busy}
                    onClick={() => onAct(p, 'withdraw')}
                  >
                    {spinner(p, Undo2)} Withdraw
                  </Button>
                ) : (
                  <Button
                    asChild
                    variant="ghost"
                    size="sm"
                    className="rounded-full"
                  >
                    <Link href={`/community/${p.researcher.id}`}>
                      View profile
                    </Link>
                  </Button>
                )
              }
            />
          );
        })}
      </ul>
      <Pager
        page={data.page}
        pageSize={data.pageSize}
        total={data.total}
        onPage={onPage}
      />
    </>
  );
}

function ConnectionsInbox() {
  const router = useRouter();
  const params = useSearchParams();
  const tab =
    TABS.find((t) => t.value === params.get('tab'))?.value ?? 'received';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const { user } = useUser();
  // Always the RECEIVED first page: its counts fill both request tabs, and it
  // is the same request the account menu badge makes, so SWR shares it
  const { data: summary } = useConnectionRequests({ direction: 'RECEIVED' });
  const { data: mine } = useConnections(user?.id);
  const act = useConnectionActions();
  const [busyId, setBusyId] = useState<string | null>(null);

  const go = (next: { tab?: Tab; page?: number }) => {
    const q = new URLSearchParams(window.location.search);
    const t = next.tab ?? tab;
    if (t === 'received') q.delete('tab');
    else q.set('tab', t);
    if (next.page && next.page > 1) q.set('page', String(next.page));
    else q.delete('page');
    router.replace(`/connections${q.size ? `?${q}` : ''}`, { scroll: false });
  };

  const onAct = async (
    p: ConnectionPersonResponse,
    action: ConnectionAction,
  ) => {
    setBusyId(p.researcher.id);
    try {
      await act(p.researcher.id, action);
      if (action !== 'connect')
        toast.success(`${DONE[action]} ${p.researcher.name}.`);
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'That did not work. Try again.',
      );
    } finally {
      setBusyId(null);
    }
  };

  const count: Record<Tab, number | undefined> = {
    received: summary?.counts.received,
    sent: summary?.counts.sent,
    connections: mine?.total,
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={
          <span className="flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5" /> Your network
          </span>
        }
        title="Connections"
        description="Answer the people who asked to connect, follow the requests you sent, and see everyone you are connected with."
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-4">
          <div
            role="tablist"
            aria-label="Connections"
            className="flex w-fit max-w-full overflow-x-auto rounded-full border border-border p-0.5"
          >
            {TABS.map((t) => (
              <button
                key={t.value}
                role="tab"
                aria-selected={tab === t.value}
                onClick={() => go({ tab: t.value })}
                className={cn(
                  'shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors',
                  tab === t.value
                    ? 'bg-foreground text-background'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t.label}
                {count[t.value] !== undefined && (
                  <span className="ml-1.5 tabular-nums opacity-70">
                    {count[t.value]}
                  </span>
                )}
              </button>
            ))}
          </div>

          <List
            tab={tab}
            page={page}
            onPage={(p) => go({ page: p })}
            busyId={busyId}
            onAct={onAct}
          />
        </div>

        <SideRail>
          <RailSection title="How connecting works">
            <ul className="space-y-2 text-[13px] text-muted-foreground">
              <li className="flex gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-cedar-700" />A
                connection needs both people: one asks, the other accepts.
              </li>
              <li className="flex gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-cedar-700" />
                If you ask someone who already asked you, you connect at once.
              </li>
              <li className="flex gap-2">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-cedar-700" />
                Declining is private: the other person is not told. They can ask
                again after 30 days.
              </li>
            </ul>
          </RailSection>
        </SideRail>
      </div>
    </div>
  );
}

export default function ConnectionsPage() {
  return (
    <Suspense>
      <ConnectionsInbox />
    </Suspense>
  );
}
