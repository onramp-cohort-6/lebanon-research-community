'use client';

import Link from 'next/link';
import { ChevronRight, ExternalLink, ShieldCheck } from 'lucide-react';
import type { AchievementResponse } from '@repo/contracts';
import {
  useMyAchievements,
  useVerificationQueue,
} from '@/hooks/use-achievements';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeader } from '@/components/page-header';
import { AchievementMark } from '@/components/provenance';
import { LogAchievementDialog } from '@/components/log-achievement-dialog';
import { ErrorPanel, StatePanel } from '@/components/state-panel';

function LedgerRow({
  a,
  children,
}: {
  a: AchievementResponse;
  children?: React.ReactNode;
}) {
  return (
    <li className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:px-5">
      <span className="w-12 shrink-0 font-mono text-sm text-gray-500">
        {a.year}
      </span>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="eyebrow">{a.type.toLowerCase()}</span>
          <AchievementMark status={a.status} org={a.institution?.shortName} />
        </div>
        <p className="font-medium text-ink">{a.title}</p>
        <p className="text-xs text-gray-600">
          {a.owner.name !== 'You' && (
            <span className="font-medium text-gray-800">{a.owner.name} · </span>
          )}
          {a.institution?.name ?? 'No institution named'}
          {a.proofUrl && (
            <a
              href={a.proofUrl}
              target="_blank"
              rel="noreferrer"
              className="ml-2 inline-flex items-center gap-0.5 text-cedar-700 hover:underline"
            >
              Proof <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </p>
        {a.rejectionReason && (
          <p className="border-l-2 border-error/40 pl-3 text-sm text-error-dark">
            {a.rejectionReason}
          </p>
        )}
      </div>
      {children}
    </li>
  );
}

export default function AchievementsPage() {
  const { achievements, error, isLoading, create } = useMyAchievements();
  const { isOrgAdmin, counts, institutions } = useVerificationQueue();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Achievement ledger"
        title="Your record"
        description="Publications, grants, awards, patents, talks and datasets. Entries show as verified only after an admin of the named institution confirms them."
        actions={<LogAchievementDialog onCreate={create} />}
      />
      {isOrgAdmin && (
        <Link
          href="/verification"
          className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 transition-colors hover:bg-muted/50"
        >
          <ShieldCheck className="h-5 w-5 shrink-0 text-cedar-700" />
          <span className="min-w-0 flex-1 text-sm">
            <span className="block font-semibold">
              {counts?.pending
                ? `${counts.pending} ${counts.pending === 1 ? 'entry is' : 'entries are'} waiting for ${institutions?.[0]?.shortName ?? 'your institution'} to verify`
                : 'Verification queue'}
            </span>
            <span className="text-muted-foreground">
              You are an admin of {institutions?.map((i) => i.name).join(', ')}.
            </span>
          </span>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </Link>
      )}

      {error ? (
        <ErrorPanel error={error} />
      ) : isLoading ? (
        <Skeleton className="h-64 rounded-lg" />
      ) : achievements?.length ? (
        <ul className="divide-y divide-gray-200 overflow-hidden rounded-3xl border border-border bg-card">
          {achievements.map((a) => (
            <LedgerRow key={a.id} a={a} />
          ))}
        </ul>
      ) : (
        <StatePanel title="Nothing logged yet">
          Log your first publication or grant to start your record.
        </StatePanel>
      )}
    </div>
  );
}
