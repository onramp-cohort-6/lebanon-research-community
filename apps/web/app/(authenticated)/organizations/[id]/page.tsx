'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { ArrowLeft, Check, Globe, Shield, X } from 'lucide-react';
import type { OrganizationUnit } from '@repo/contracts';
import { useUser } from '@/hooks/use-auth';
import { useOrganization } from '@/hooks/use-organizations';
import { ApiError } from '@/lib/api';
import { PageHeader, SectionTitle } from '@/components/page-header';
import { ErrorPanel, StatePanel } from '@/components/state-panel';
import { OrganizationStatusChip } from '@/components/organization-status-chip';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatDate, organizationKindLabel, unitKindLabel } from '@/lib/format';

/** Units arrive as a flat list; parentId builds the tree. */
function UnitTree({
  units,
  parentId = null,
}: {
  units: OrganizationUnit[];
  parentId?: string | null;
}) {
  const level = units.filter((u) => u.parentId === parentId);
  if (!level.length) return null;
  return (
    <ul
      className={
        parentId
          ? 'mt-1 ml-3 space-y-1 border-l border-border pl-3'
          : 'space-y-1'
      }
    >
      {level.map((u) => (
        <li key={u.id}>
          <div className="flex items-baseline gap-2 text-sm">
            <span className="text-ink">{u.name}</span>
            <span className="font-mono text-[11px] text-muted-foreground uppercase">
              {unitKindLabel[u.kind]}
            </span>
          </div>
          <UnitTree units={units} parentId={u.id} />
        </li>
      ))}
    </ul>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <SectionTitle>{title}</SectionTitle>
      {children}
    </section>
  );
}

export default function OrganizationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, isLoading: userLoading } = useUser();
  const isPlatformAdmin = user?.isPlatformAdmin === true;
  const [dialog, setDialog] = useState<'approve' | 'reject' | null>(null);
  const [busy, setBusy] = useState(false);

  const {
    organization: org,
    isLoading,
    error,
    approve,
    reject,
  } = useOrganization(id, { enabled: isPlatformAdmin });

  const decide = async () => {
    setBusy(true);
    try {
      if (dialog === 'approve') {
        const { organization } = await approve();
        const first = organization.requestedBy;
        toast.success(
          first
            ? `Institution approved. ${first.name || first.email} is now its admin.`
            : 'Institution approved',
        );
      } else {
        await reject();
        toast.success('Request rejected');
      }
      setDialog(null);
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : 'Could not save the decision',
      );
    } finally {
      setBusy(false);
    }
  };

  if (userLoading || (isPlatformAdmin && isLoading))
    return <Skeleton className="h-80 rounded-2xl" />;

  if (!isPlatformAdmin)
    return (
      <StatePanel kind="error" title="Platform admins only">
        This page is part of the platform admin console.
      </StatePanel>
    );

  if (error) return <ErrorPanel error={error} />;
  if (!org) return <StatePanel title="Institution not found" />;

  return (
    <div className="space-y-4">
      <Link
        href="/organizations"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Institutions
      </Link>

      <PageHeader
        eyebrow={
          <span className="flex items-center gap-1.5">
            <Shield className="h-3.5 w-3.5" /> {organizationKindLabel[org.kind]}
            {org.city && ` · ${org.city}`}
          </span>
        }
        title={
          <span className="flex flex-wrap items-center gap-3">
            {org.name}
            <OrganizationStatusChip status={org.status} />
          </span>
        }
        description={org.description ?? undefined}
        actions={
          org.status === 'PENDING' && (
            <>
              <Button variant="outline" onClick={() => setDialog('reject')}>
                <X className="h-4 w-4" /> Reject
              </Button>
              <Button onClick={() => setDialog('approve')}>
                <Check className="h-4 w-4" /> Approve
              </Button>
            </>
          )
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <Section title="Faculties and departments">
            {org.units.length ? (
              <UnitTree units={org.units} />
            ) : (
              <p className="text-sm text-muted-foreground">
                No units yet. The institution&apos;s admins add them.
              </p>
            )}
          </Section>

          <Section title="Admins">
            {org.admins.length ? (
              <ul className="divide-y divide-border">
                {org.admins.map((a) => (
                  <li
                    key={`${a.id}-${a.unit?.id ?? 'all'}`}
                    className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm"
                  >
                    <span>
                      <span className="font-medium text-ink">
                        {a.name || a.email}
                      </span>
                      <span className="ml-2 text-muted-foreground">
                        {a.email}
                      </span>
                    </span>
                    <span className="text-[13px] text-muted-foreground">
                      {a.unit ? a.unit.name : 'Whole institution'}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                No admins yet, so nobody can verify achievements for this
                institution.
              </p>
            )}
          </Section>
        </div>

        <div className="space-y-4">
          <Section title="Details">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Short name</dt>
                <dd className="font-mono">{org.shortName}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Affiliated people</dt>
                <dd className="tabular-nums">{org.counts.affiliations}</dd>
              </div>
              {org.website && (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Website</dt>
                  <dd className="min-w-0 truncate">
                    <a
                      href={org.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-cedar-700 hover:underline"
                    >
                      <Globe className="h-3.5 w-3.5" />
                      {org.website.replace(/^https?:\/\//, '')}
                    </a>
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">
                  {org.requestedBy ? 'Requested' : 'Added'}
                </dt>
                <dd>{formatDate(org.createdAt)}</dd>
              </div>
              {org.requestedBy && (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Requested by</dt>
                  <dd className="truncate">
                    {org.requestedBy.name || org.requestedBy.email}
                  </dd>
                </div>
              )}
              {org.approvedAt && (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Approved</dt>
                  <dd>
                    {formatDate(org.approvedAt)}
                    {org.approvedBy && ` by ${org.approvedBy.name}`}
                  </dd>
                </div>
              )}
            </dl>
          </Section>

          {(org.parent || org.children.length > 0) && (
            <Section title="Linked organizations">
              <ul className="space-y-1.5 text-sm">
                {org.parent && (
                  <li>
                    <span className="text-muted-foreground">Under </span>
                    <Link
                      href={`/organizations/${org.parent.id}`}
                      className="text-cedar-700 hover:underline"
                    >
                      {org.parent.name}
                    </Link>
                  </li>
                )}
                {org.children.map((c) => (
                  <li key={c.id}>
                    <span className="text-muted-foreground">Includes </span>
                    <Link
                      href={`/organizations/${c.id}`}
                      className="text-cedar-700 hover:underline"
                    >
                      {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[13px] text-muted-foreground">
                Linked organizations keep their own admins.
              </p>
            </Section>
          )}
        </div>
      </div>

      <Dialog
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialog === 'approve' ? 'Approve' : 'Reject'} {org.name}?
            </DialogTitle>
            <DialogDescription>
              {dialog === 'approve'
                ? org.requestedBy
                  ? `It will appear in institution lists, researchers can add it as an affiliation, and its admins can verify achievements. ${org.requestedBy.name || org.requestedBy.email}, who requested it, becomes its first admin.`
                  : 'The account that asked for it is gone, so it would have no admin. Reject the request instead.'
                : 'The request is closed and the institution is not listed. The requester can send a new request.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDialog(null)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button
              variant={dialog === 'reject' ? 'destructive' : 'default'}
              onClick={decide}
              disabled={busy || (dialog === 'approve' && !org.requestedBy)}
            >
              {dialog === 'approve' ? 'Approve' : 'Reject'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
