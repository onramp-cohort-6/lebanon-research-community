'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ChevronRight, Shield } from 'lucide-react';
import type { OrganizationStatus } from '@repo/contracts';
import { useUser } from '@/hooks/use-auth';
import { useOrganizations } from '@/hooks/use-organizations';
import { PageHeader } from '@/components/page-header';
import { ErrorPanel, StatePanel } from '@/components/state-panel';
import { Skeleton } from '@/components/ui/skeleton';
import { OrganizationStatusChip } from '@/components/organization-status-chip';
import { formatDate, organizationKindLabel } from '@/lib/format';
import { cn } from '@/lib/utils';

const TABS: { value: OrganizationStatus | 'ALL'; label: string }[] = [
  { value: 'PENDING', label: 'Requests' },
  { value: 'ACTIVE', label: 'Listed' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'SUSPENDED', label: 'Suspended' },
  { value: 'ALL', label: 'All' },
];

export default function OrganizationsPage() {
  const { user, isLoading: userLoading } = useUser();
  const [tab, setTab] = useState<OrganizationStatus | 'ALL'>('PENDING');
  const isPlatformAdmin = user?.isPlatformAdmin === true;

  const { organizations, total, isLoading, error } = useOrganizations({
    status: tab === 'ALL' ? undefined : tab,
    enabled: isPlatformAdmin,
  });

  if (userLoading) return <Skeleton className="h-64 rounded-2xl" />;

  if (!isPlatformAdmin)
    return (
      <StatePanel kind="error" title="Platform admins only">
        This console reviews requests to add institutions. Institution admins
        manage their own people from the verification queue.
      </StatePanel>
    );

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={
          <span className="flex items-center gap-1.5">
            <Shield className="h-3.5 w-3.5" /> Platform admin
          </span>
        }
        title="Institutions"
        description="Universities, companies and research centres listed on CedarScholar. Approve a request only after checking that the institution exists and the requester works there."
      />

      <div
        role="tablist"
        aria-label="Status"
        className="flex w-fit flex-wrap rounded-full border border-border p-0.5"
      >
        {TABS.map((t) => (
          <button
            key={t.value}
            role="tab"
            aria-selected={tab === t.value}
            onClick={() => setTab(t.value)}
            className={cn(
              'rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors',
              tab === t.value
                ? 'bg-foreground text-background'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error ? (
        <ErrorPanel error={error} />
      ) : isLoading && !organizations ? (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 rounded-2xl" />
          ))}
        </div>
      ) : organizations?.length ? (
        <>
          <p className="text-sm text-muted-foreground">
            {total} {total === 1 ? 'institution' : 'institutions'}
          </p>
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
            {organizations.map((org) => (
              <li key={org.id}>
                <Link
                  href={`/organizations/${org.id}`}
                  className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border font-mono text-[11px] font-semibold text-ink">
                    {org.shortName.slice(0, 4)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-medium text-ink">
                        {org.name}
                      </span>
                      <OrganizationStatusChip status={org.status} />
                    </div>
                    <p className="mt-0.5 truncate text-[13px] text-muted-foreground">
                      {organizationKindLabel[org.kind]}
                      {org.city && ` · ${org.city}`}
                      {org.parent && ` · under ${org.parent.shortName}`}
                      {org.requestedBy
                        ? ` · requested by ${org.requestedBy.name || org.requestedBy.email} on ${formatDate(org.createdAt)}`
                        : ` · added ${formatDate(org.createdAt)}`}
                    </p>
                  </div>
                  <dl className="hidden shrink-0 gap-5 text-right text-[13px] sm:flex">
                    <div>
                      <dt className="text-muted-foreground">People</dt>
                      <dd className="font-medium tabular-nums">
                        {org.counts.affiliations}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Units</dt>
                      <dd className="font-medium tabular-nums">
                        {org.counts.units}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Admins</dt>
                      <dd className="font-medium tabular-nums">
                        {org.counts.admins}
                      </dd>
                    </div>
                  </dl>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <StatePanel
          title={tab === 'PENDING' ? 'No requests waiting' : 'None here'}
        >
          {tab === 'PENDING'
            ? 'When someone asks to add their institution, the request appears here.'
            : 'No institution has this status.'}
        </StatePanel>
      )}
    </div>
  );
}
