'use client';

import Link from 'next/link';
import { use, useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Check,
  ExternalLink,
  Loader2,
  UserPlus,
} from 'lucide-react';
import type { ConnectionStatus } from '@repo/contracts';
import { useResearcher } from '@/hooks/use-researchers';
import { ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ResearcherAvatar } from '@/components/researcher-avatar';
import { PaperCover } from '@/components/paper-cover';
import { topicFor } from '@/lib/topics';
import { AchievementMark } from '@/components/provenance';
import { ErrorPanel, StatePanel } from '@/components/state-panel';

const connectLabel: Record<ConnectionStatus, string> = {
  SELF: 'This is you',
  NONE: 'Connect',
  PENDING_SENT: 'Request sent',
  PENDING_RECEIVED: 'Accept request',
  CONNECTED: 'Connected',
};

export default function ResearcherPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { researcher: r, error, isLoading, connect } = useResearcher(id);
  const [busy, setBusy] = useState(false);

  if (error) return <ErrorPanel error={error} />;
  if (isLoading || !r) return <Skeleton className="h-72 rounded-lg" />;

  const canConnect =
    r.connectionStatus === 'NONE' || r.connectionStatus === 'PENDING_RECEIVED';
  const onConnect = async () => {
    setBusy(true);
    try {
      const updated = await connect();
      toast.success(
        updated.connectionStatus === 'CONNECTED'
          ? `You are now connected with ${r.name}.`
          : `Request sent to ${r.name}.`,
      );
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'The request could not be sent.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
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
        <div className="flex flex-col gap-4 px-5 pb-6 sm:flex-row sm:items-start sm:gap-6 md:px-8">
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
              <span>{r.connectionCount} connections</span>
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
            <Button
              onClick={onConnect}
              disabled={!canConnect || busy}
              variant={canConnect ? 'default' : 'outline'}
              className={!canConnect ? 'bg-card' : undefined}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : r.connectionStatus === 'CONNECTED' ? (
                <Check className="h-4 w-4" />
              ) : (
                <UserPlus className="h-4 w-4" />
              )}
              {connectLabel[r.connectionStatus]}
            </Button>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_300px]">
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

        <aside className="space-y-6">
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
