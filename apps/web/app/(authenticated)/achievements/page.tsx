'use client';

import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  ChevronRight,
  ExternalLink,
  Loader2,
  Pencil,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  AchievementCreateRequest,
  AchievementResponse,
} from '@repo/contracts';
import { ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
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

type Ledger = ReturnType<typeof useMyAchievements>;

// What the owner can do with an entry, by its status (task-12): ask the named
// institution, ask again after a rejection, withdraw a waiting request; edit
// and delete always
function RowActions({ a, ledger }: { a: AchievementResponse; ledger: Ledger }) {
  const [busy, setBusy] = useState(false);
  const org = a.institution?.shortName;
  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(done);
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'That did not work. Try again.',
      );
    } finally {
      setBusy(false);
    }
  };
  const ask = org && (a.status === 'SELF_REPORTED' || a.status === 'REJECTED');

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-1 sm:justify-end">
      {ask && (
        <Button
          size="sm"
          disabled={busy}
          onClick={() =>
            run(() => ledger.ask(a.id), `Sent to ${org} for verification.`)
          }
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {a.status === 'REJECTED' ? 'Ask again' : `Ask ${org} to verify`}
        </Button>
      )}
      {a.status === 'PENDING' && (
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => run(() => ledger.withdraw(a.id), 'Request withdrawn.')}
        >
          Withdraw request
        </Button>
      )}
      <LogAchievementDialog
        entry={a}
        onSave={(body: AchievementCreateRequest) => ledger.update(a.id, body)}
        trigger={
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            aria-label={`Edit ${a.title}`}
          >
            <Pencil className="h-4 w-4" />
          </Button>
        }
      />
      <DeleteEntry
        a={a}
        disabled={busy}
        onDelete={() => run(() => ledger.remove(a.id), 'Deleted.')}
      />
    </div>
  );
}

function DeleteEntry({
  a,
  disabled,
  onDelete,
}: {
  a: AchievementResponse;
  disabled: boolean;
  onDelete: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          size="sm"
          variant="ghost"
          disabled={disabled}
          aria-label={`Delete ${a.title}`}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete this entry?</DialogTitle>
          <DialogDescription>
            &ldquo;{a.title}&rdquo; is removed from your record
            {a.status === 'VERIFIED' ? ', with its Verified mark' : ''}. This
            cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={async () => {
              setOpen(false);
              await onDelete();
            }}
          >
            Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function AchievementsPage() {
  const ledger = useMyAchievements();
  const { achievements, error, isLoading, create } = ledger;
  const { isOrgAdmin, counts, institutions } = useVerificationQueue();

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Achievement ledger"
        title="Your record"
        description="Publications, grants, awards, patents, talks and datasets. An entry shows as verified only after you ask the named institution and one of its admins confirms it."
        actions={<LogAchievementDialog onSave={create} />}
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
            <LedgerRow key={a.id} a={a}>
              <RowActions a={a} ledger={ledger} />
            </LedgerRow>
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
