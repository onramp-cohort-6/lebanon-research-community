'use client';

import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import {
  AlertTriangle,
  BadgeCheck,
  Check,
  ExternalLink,
  Loader2,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  achievementTypeSchema,
  type AchievementType,
  type VerificationItemResponse,
  type VerificationQueueRequest,
} from '@repo/contracts';
import { useVerificationQueue } from '@/hooks/use-achievements';
import { ApiError } from '@/lib/api';
import { achievementTypeLabel, formatDate, timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PageHeader } from '@/components/page-header';
import { InstitutionAdmins } from '@/components/institution-admins';
import { AchievementMark, Mark } from '@/components/provenance';
import { ResearcherAvatar } from '@/components/researcher-avatar';
import { RailSection, SideRail } from '@/components/side-rail';
import { ErrorPanel, StatePanel } from '@/components/state-panel';

type Status = NonNullable<VerificationQueueRequest['status']>;
const TABS: {
  value: Status;
  label: string;
  key: 'pending' | 'verified' | 'rejected';
}[] = [
  { value: 'PENDING', label: 'Waiting', key: 'pending' },
  { value: 'VERIFIED', label: 'Verified', key: 'verified' },
  { value: 'REJECTED', label: 'Rejected', key: 'rejected' },
];

const REJECT_REASONS = [
  'Our records do not list this person at the institution for that year.',
  'The proof link does not mention the institution.',
  'The proof link does not open or does not match the title.',
];

function AffiliationCheck({ a }: { a: VerificationItemResponse }) {
  const name = a.institution?.shortName ?? 'your institution';
  if (a.affiliationMatches)
    return (
      <Mark tone="verified" icon={Check}>
        Lists {name} as affiliation
      </Mark>
    );
  return (
    <Mark tone="pending" icon={AlertTriangle}>
      {a.owner.primaryAffiliation
        ? `Lists ${a.owner.primaryAffiliation.shortName}, not ${name}`
        : 'No affiliation listed'}
    </Mark>
  );
}

function ItemCard({
  a,
  busy,
  onVerify,
  onReject,
}: {
  a: VerificationItemResponse;
  busy: boolean;
  onVerify: () => void;
  onReject: () => void;
}) {
  const proofHost = a.proofUrl
    ? new URL(a.proofUrl).hostname.replace(/^www\./, '')
    : null;
  return (
    <li className="space-y-4 rounded-2xl border border-border bg-card p-4 md:p-4">
      <div className="flex items-start gap-3">
        <ResearcherAvatar name={a.owner.name} />
        <div className="min-w-0 flex-1">
          <Link
            href={`/community/${a.owner.id}`}
            className="font-semibold hover:underline"
          >
            {a.owner.name}
          </Link>
          <p className="truncate text-sm text-muted-foreground">
            {a.owner.headline}
          </p>
        </div>
        <span className="shrink-0 text-xs text-muted-foreground">
          {a.status === 'PENDING'
            ? `Sent ${timeAgo(a.submittedAt)}`
            : formatDate(a.submittedAt)}
        </span>
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-medium text-muted-foreground">
          {achievementTypeLabel[a.type]} · {a.year}
        </p>
        <p className="font-display text-lg leading-snug font-semibold">
          {a.title}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <AffiliationCheck a={a} />
        {proofHost ? (
          <a
            href={a.proofUrl ?? undefined}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-0.5 text-xs font-medium text-cedar-700 hover:bg-muted"
          >
            <ExternalLink className="h-3 w-3" /> Proof on {proofHost}
          </a>
        ) : (
          <Mark tone="pending" icon={AlertTriangle}>
            No proof link
          </Mark>
        )}
      </div>

      {a.status === 'PENDING' ? (
        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <Button
            variant="outline"
            className="rounded-full bg-card"
            disabled={busy}
            onClick={onReject}
          >
            <X className="h-4 w-4" /> Reject
          </Button>
          <Button className="rounded-full" disabled={busy} onClick={onVerify}>
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <BadgeCheck className="h-4 w-4" />
            )}
            Verify for {a.institution?.shortName}
          </Button>
        </div>
      ) : (
        <div className="space-y-2 border-t border-border pt-4 text-sm">
          <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
            <AchievementMark status={a.status} org={a.institution?.shortName} />
            {a.reviewedBy && (
              <span>
                by {a.reviewedBy.name === 'You' ? 'you' : a.reviewedBy.name}
                {a.reviewedAt && ` · ${timeAgo(a.reviewedAt)}`}
              </span>
            )}
          </p>
          {a.rejectionReason && (
            <p className="border-l-2 border-error/40 pl-3 text-error-dark">
              {a.rejectionReason}
            </p>
          )}
        </div>
      )}
    </li>
  );
}

function Queue() {
  const router = useRouter();
  const params = useSearchParams();
  const status = (TABS.find((t) => t.value === params.get('status'))?.value ??
    'PENDING') as Status;
  const type = (params.get('type') as AchievementType | null) ?? undefined;
  const institutionId = params.get('institution') ?? undefined;
  const [q, setQ] = useState('');
  const {
    items,
    counts,
    institutions,
    forbidden,
    error,
    isLoading,
    refresh,
    review,
  } = useVerificationQueue({
    status,
    type,
    institutionId,
    q: q.trim() || undefined,
  });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<VerificationItemResponse | null>(
    null,
  );
  const [reason, setReason] = useState('');

  // Read the live URL, not the render's copy, so quick successive changes don't undo each other
  const setParam = (key: string, value: string | undefined) => {
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`/verification${next.size ? `?${next}` : ''}`, {
      scroll: false,
    });
  };

  const decide = async (
    a: VerificationItemResponse,
    decision: 'VERIFY' | 'REJECT',
  ) => {
    setBusyId(a.id);
    try {
      await review(
        a.id,
        decision === 'VERIFY'
          ? { decision, submittedAt: String(a.submittedAt) }
          : {
              decision,
              reason: reason.trim(),
              submittedAt: String(a.submittedAt),
            },
      );
      toast.success(
        decision === 'VERIFY'
          ? `Verified. “${a.title}” now shows “Verified by ${a.institution?.shortName}” on ${a.owner.name}’s profile.`
          : `Rejected. ${a.owner.name} will see your reason and can resubmit.`,
      );
      setRejecting(null);
      setReason('');
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        // The owner changed the entry since this list loaded: show the current
        // version and let the admin look again, never retry on their behalf
        setRejecting(null);
        setReason('');
        await refresh();
        toast.error(
          'This entry changed since you opened it. The queue is refreshed: check it again before deciding.',
        );
        return;
      }
      toast.error(
        e instanceof ApiError
          ? e.message
          : 'The review was not saved. Try again.',
      );
    } finally {
      setBusyId(null);
    }
  };

  if (forbidden)
    return (
      <StatePanel
        kind="error"
        title="This page is for institution admins"
        action={
          <Button asChild className="rounded-full">
            <Link href="/achievements">Go to your ledger</Link>
          </Button>
        }
      >
        Only admins of a university or research centre can verify achievements,
        and only for their own institution.
      </StatePanel>
    );

  const institution =
    institutions?.find((i) => i.id === institutionId) ?? institutions?.[0];

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" /> Institution admin
            {institution && ` · ${institution.name}`}
          </span>
        }
        title="Verification queue"
        description="Researchers asked your institution to confirm these entries. A verified entry shows “Verified by” your institution on their profile, so verify only what matches your records."
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Status"
              className="flex rounded-full border border-border p-0.5"
            >
              {TABS.map((t) => (
                <button
                  key={t.value}
                  role="tab"
                  aria-selected={status === t.value}
                  onClick={() =>
                    setParam(
                      'status',
                      t.value === 'PENDING' ? undefined : t.value,
                    )
                  }
                  className={cn(
                    'rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors',
                    status === t.value
                      ? 'bg-foreground text-background'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {t.label}
                  {counts && (
                    <span className="ml-1.5 tabular-nums opacity-70">
                      {counts[t.key]}
                    </span>
                  )}
                </button>
              ))}
            </div>
            {institutions && institutions.length > 1 && (
              <>
                <label htmlFor="v-inst" className="sr-only">
                  Institution
                </label>
                <select
                  id="v-inst"
                  value={institution?.id}
                  onChange={(e) => setParam('institution', e.target.value)}
                  className="h-9 rounded-full border border-border bg-card px-3 text-sm"
                >
                  {institutions.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <label htmlFor="v-q" className="sr-only">
                Search by researcher or title
              </label>
              <input
                id="v-q"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by researcher or title"
                className="h-10 w-full rounded-xl border border-border bg-card pr-3 pl-9 text-sm outline-none focus:border-cedar-500 focus:ring-4 focus:ring-cedar-500/15"
              />
            </div>
            <label htmlFor="v-type" className="sr-only">
              Type
            </label>
            <select
              id="v-type"
              value={type ?? ''}
              onChange={(e) => setParam('type', e.target.value || undefined)}
              className="h-10 rounded-xl border border-border bg-card px-3 text-sm"
            >
              <option value="">All types</option>
              {achievementTypeSchema.options.map((t) => (
                <option key={t} value={t}>
                  {achievementTypeLabel[t]}
                </option>
              ))}
            </select>
          </div>

          {error ? (
            <ErrorPanel error={error} />
          ) : isLoading && !items ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-52 rounded-2xl" />
              ))}
            </div>
          ) : items?.length ? (
            <>
              <p className="text-sm text-muted-foreground">
                {items.length} {items.length === 1 ? 'entry' : 'entries'}
                {status === 'PENDING' && ', oldest first'}
              </p>
              <ul className="space-y-3">
                {items.map((a) => (
                  <ItemCard
                    key={a.id}
                    a={a}
                    busy={busyId === a.id}
                    onVerify={() => decide(a, 'VERIFY')}
                    onReject={() => {
                      setReason('');
                      setRejecting(a);
                    }}
                  />
                ))}
              </ul>
            </>
          ) : (
            <StatePanel
              title={
                status === 'PENDING' && !q && !type
                  ? 'Nothing waiting'
                  : 'No entries match'
              }
            >
              {status === 'PENDING' && !q && !type
                ? 'New entries that name your institution appear here. You will also get a notification.'
                : 'Try another type or clear the search.'}
            </StatePanel>
          )}

          {institution?.wholeInstitution && (
            <InstitutionAdmins
              key={institution.id}
              institutionId={institution.id}
              institutionName={institution.name}
              onLeft={() => setParam('institution', undefined)}
            />
          )}
        </div>

        <SideRail>
          <RailSection title="Before you verify">
            <ul className="space-y-2 text-[13px] text-muted-foreground">
              <li className="flex gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-cedar-700" />
                The person was at your institution when the work was done.
              </li>
              <li className="flex gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-cedar-700" />
                The proof link opens and names your institution.
              </li>
              <li className="flex gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-cedar-700" />
                Title, year and type match the proof.
              </li>
            </ul>
            <p className="mt-3 border-t border-border pt-2.5 text-xs text-muted-foreground">
              Every decision is recorded with your name. If the work belongs to
              another institution, reject it and say which one, so the
              researcher can ask them instead.
            </p>
          </RailSection>
        </SideRail>
      </div>

      <Dialog open={!!rejecting} onOpenChange={(o) => !o && setRejecting(null)}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">
              Reject “{rejecting?.title}”
            </DialogTitle>
            <DialogDescription>
              {rejecting?.owner.name} sees your reason and can resubmit with
              better proof.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {REJECT_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setReason(r)}
                  className="rounded-full border border-border px-2.5 py-1 text-left text-xs text-muted-foreground hover:border-gray-400 hover:text-foreground"
                >
                  {r}
                </button>
              ))}
            </div>
            <Label htmlFor="reject-reason">Reason</Label>
            <Textarea
              id="reject-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="What is missing, or what does not match your records?"
              className="resize-none"
            />
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              className="rounded-full"
              onClick={() => setRejecting(null)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              className="rounded-full"
              disabled={reason.trim().length < 5 || busyId !== null}
              onClick={() => rejecting && decide(rejecting, 'REJECT')}
            >
              Reject entry
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function VerificationPage() {
  return (
    <Suspense>
      <Queue />
    </Suspense>
  );
}
