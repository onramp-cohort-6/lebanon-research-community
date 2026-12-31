'use client';

import Link from 'next/link';
import { use, useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Check,
  Clock,
  ExternalLink,
  Loader2,
  Undo2,
  UserPlus,
  X,
} from 'lucide-react';
import type { ConnectionStatus } from '@repo/contracts';
import { useResearcher } from '@/hooks/use-researchers';
import {
  useConnectionActions,
  useConnections,
  type ConnectionAction,
} from '@/hooks/use-connections';
import { plural, timeAgo } from '@/lib/format';
import { ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ResearcherAvatar } from '@/components/researcher-avatar';
import { PaperCover } from '@/components/paper-cover';
import { topicFor } from '@/lib/topics';
import { AchievementMark } from '@/components/provenance';
import { ErrorPanel, StatePanel } from '@/components/state-panel';
import { ResearcherPapers } from '@/components/researcher-papers';
import { RemoveConnectionButton } from '@/components/remove-connection-button';
import {
  ConnectionPersonRow,
  ShowMore,
} from '@/components/connection-person-row';

const SUCCESS: Record<ConnectionAction, (name: string) => string> = {
  connect: (n) => `Request sent to ${n}.`,
  accept: (n) => `You are now connected with ${n}.`,
  decline: () => 'Request declined. They are not told.',
  withdraw: () => 'Request withdrawn.',
  remove: (n) => `Removed ${n} from your connections.`,
};

/** What the viewer can do about this person, by their current status. */
function ConnectionButtons({
  personId,
  name,
  status,
  requestId,
}: {
  personId: string;
  name: string;
  status: ConnectionStatus;
  requestId: string | null; // the request to answer, when they asked
}) {
  const act = useConnectionActions();
  const [busy, setBusy] = useState<ConnectionAction | null>(null);

  const run = async (action: ConnectionAction) => {
    setBusy(action);
    try {
      const state = await act(personId, action, requestId);
      // A request to someone who had already asked you connects at once
      toast.success(
        action === 'connect' && state.connectionStatus === 'CONNECTED'
          ? SUCCESS.accept(name)
          : SUCCESS[action](name),
      );
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'That did not work. Try again.',
      );
    } finally {
      setBusy(null);
    }
  };
  const icon = (action: ConnectionAction, Icon: typeof UserPlus) =>
    busy === action ? (
      <Loader2 className="h-4 w-4 animate-spin" />
    ) : (
      <Icon className="h-4 w-4" />
    );

  switch (status) {
    case 'SELF':
      return null;
    case 'NONE':
      return (
        <Button disabled={!!busy} onClick={() => run('connect')}>
          {icon('connect', UserPlus)} Connect
        </Button>
      );
    case 'PENDING_SENT':
      return (
        <>
          <Button variant="outline" className="bg-card" disabled>
            <Clock className="h-4 w-4" /> Request sent
          </Button>
          <Button
            variant="ghost"
            disabled={!!busy}
            onClick={() => run('withdraw')}
          >
            {icon('withdraw', Undo2)} Withdraw
          </Button>
        </>
      );
    case 'PENDING_RECEIVED':
      return (
        <>
          <Button disabled={!!busy} onClick={() => run('accept')}>
            {icon('accept', Check)} Accept
          </Button>
          <Button
            variant="outline"
            className="bg-card"
            disabled={!!busy}
            onClick={() => run('decline')}
          >
            {icon('decline', X)} Decline
          </Button>
        </>
      );
    case 'CONNECTED':
      return (
        <>
          <Button variant="outline" className="bg-card" disabled>
            <Check className="h-4 w-4" /> Connected
          </Button>
          <RemoveConnectionButton
            name={name}
            disabled={!!busy}
            onConfirm={() => run('remove')}
          />
        </>
      );
  }
}

/** The person's connections, newest first, with "Show more" (task-11). */
function ConnectionsSection({
  personId,
  count,
}: {
  personId: string;
  count: number;
}) {
  const list = useConnections(personId);
  const { items, error, isLoading } = list;
  return (
    <section aria-labelledby="connections" className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 id="connections" className="text-xl">
          Connections
        </h2>
        <span className="text-sm text-gray-600 tabular-nums">{count}</span>
      </div>
      {error ? (
        <ErrorPanel error={error} />
      ) : isLoading && !items ? (
        <div className="space-y-2">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-20 rounded-2xl" />
          ))}
        </div>
      ) : items?.length ? (
        <>
          <ul className="space-y-2">
            {items.map((p) => (
              <ConnectionPersonRow
                key={p.researcher.id}
                person={p}
                meta={`Connected ${timeAgo(p.since)}`}
              />
            ))}
          </ul>
          <ShowMore
            shown={items.length}
            total={list.total}
            hasMore={list.hasMore}
            loading={list.loadingMore}
            onClick={list.showMore}
          />
        </>
      ) : (
        <StatePanel title="No connections yet" />
      )}
    </section>
  );
}

export default function ResearcherPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { researcher: r, error, isLoading } = useResearcher(id);

  if (error) return <ErrorPanel error={error} />;
  if (isLoading || !r) return <Skeleton className="h-72 rounded-lg" />;

  return (
    <div className="space-y-5">
      <Link
        href="/community"
        className="inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" /> Directory
      </Link>

      <header className="overflow-hidden rounded-3xl border border-border bg-card">
        <div className="h-32 md:h-44">
          <PaperCover seed={r.id} topic={topicFor(r.fields)} />
        </div>
        <div className="flex flex-col gap-4 px-4 pb-6 sm:flex-row sm:items-start sm:gap-6 md:px-8">
          <span className="-mt-12 w-fit rounded-full md:-mt-14">
            <ResearcherAvatar
              name={r.name}
              size="lg"
              className="ring-4 ring-card"
            />
          </span>
          <div className="min-w-0 flex-1 space-y-2 sm:pt-4">
            <h1>{r.name}</h1>
            <p className="text-[15px] text-gray-700">{r.headline}</p>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-600">
              <span className="flex items-center gap-1">
                {r.city}
                {r.isAbroad && ', abroad'}
              </span>
              <span>{plural(r.connectionCount, 'connection')}</span>
              {r.orcid && (
                <span className="font-mono text-xs">ORCID {r.orcid}</span>
              )}
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {r.fields.map((f) => (
                <span
                  key={f}
                  className="rounded-full bg-cedar-50 px-2.5 py-0.5 text-xs text-cedar-800"
                >
                  {f}
                </span>
              ))}
            </div>
          </div>
          <div className="flex gap-2">
            <ConnectionButtons
              personId={r.id}
              name={r.name}
              status={r.connectionStatus}
              requestId={r.connectionRequestId}
            />
          </div>
        </div>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-8">
          <section aria-labelledby="ledger">
            <div className="mb-4 flex items-baseline justify-between">
              <h2 id="ledger" className="text-xl">
                Achievement ledger
              </h2>
              <span className="flex items-center gap-1 text-sm text-cedar-700">
                {r.verifiedAchievementCount} verified
              </span>
            </div>
            {r.achievements.length ? (
              <ol className="relative space-y-0 border-l border-border pl-6">
                {r.achievements.map((a) => (
                  <li key={a.id} className="relative pb-6 last:pb-0">
                    <span
                      className={`absolute top-1.5 -left-[29px] h-2.5 w-2.5 rounded-full ring-4 ring-background ${a.status === 'VERIFIED' ? 'bg-cedar-700' : 'bg-gray-400'}`}
                      aria-hidden="true"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-gray-500">
                        {a.year}
                      </span>
                      <span className="eyebrow">{a.type.toLowerCase()}</span>
                      <AchievementMark
                        status={a.status}
                        org={a.institution?.shortName}
                      />
                    </div>
                    <p className="mt-1 font-medium text-ink">{a.title}</p>
                    {a.proofUrl && (
                      <a
                        href={a.proofUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-0.5 inline-flex items-center gap-1 text-xs text-cedar-700 hover:underline"
                      >
                        Proof <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </li>
                ))}
              </ol>
            ) : (
              <StatePanel title="No achievements logged yet" />
            )}
          </section>
          <ResearcherPapers
            key={r.id}
            id={r.id}
            isMe={r.connectionStatus === 'SELF'}
          />
          <ConnectionsSection personId={r.id} count={r.connectionCount} />
        </div>

        <aside className="space-y-4">
          {r.bio && (
            <section className="space-y-2">
              <h2 className="text-lg">About</h2>
              <p className="text-sm leading-relaxed text-gray-700">{r.bio}</p>
            </section>
          )}
          <section className="space-y-2">
            <h2 className="text-lg">Affiliations</h2>
            {r.affiliations.length ? (
              <ul className="space-y-2 text-sm">
                {r.affiliations.map((a) => (
                  <li
                    key={a.institution.id}
                    className="flex items-start justify-between gap-2"
                  >
                    <span>
                      <span className="block font-medium text-ink">
                        {a.institution.name}
                      </span>
                      <span className="text-gray-600">{a.role}</span>
                    </span>
                    {a.isPrimary && (
                      <span className="eyebrow mt-0.5 text-cedar-700">
                        Primary
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-gray-600">No affiliations listed.</p>
            )}
          </section>
          <section className="space-y-2">
            <h2 className="text-lg">Clubs</h2>
            {r.clubs.length ? (
              <ul className="space-y-1 text-sm">
                {r.clubs.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/clubs/${c.slug}`}
                      className="text-cedar-700 hover:underline"
                    >
                      {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-gray-600">
                Not a member of any public club.
              </p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
