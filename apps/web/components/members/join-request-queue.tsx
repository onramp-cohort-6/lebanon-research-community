'use client';

import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { Check, X } from 'lucide-react';
import type {
  JoinRequestReviewRequest,
  MemberListResponse,
} from '@repo/contracts';
import { ApiError } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { ResearcherAvatar } from '@/components/researcher-avatar';

/** How long the Undo button stays on the toast (the API allows 15 minutes). */
const UNDO_TOAST_MS = 15_000;

/** The admin's queue of people asking to join, with Approve and Decline. */
export function JoinRequestQueue({
  joinRequests,
  review,
  undo,
}: {
  joinRequests: MemberListResponse['joinRequests'];
  review: (
    requestId: string,
    body: JoinRequestReviewRequest,
  ) => Promise<unknown>;
  undo: (requestId: string) => Promise<void>;
}) {
  // Request ids whose decision is on its way
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const setRowBusy = (id: string, on: boolean) =>
    setBusy((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const undoApproval = async (id: string) => {
    try {
      await undo(id);
      toast.success('Approval undone. The request is back in the queue.');
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'The approval could not be undone.',
      );
    }
  };

  const decide = async (
    id: string,
    name: string,
    decision: 'APPROVE' | 'REJECT',
  ) => {
    setRowBusy(id, true);
    try {
      await review(id, { decision });
      if (decision === 'APPROVE') {
        toast.success(`${name} is now a member.`, {
          duration: UNDO_TOAST_MS,
          action: { label: 'Undo', onClick: () => undoApproval(id) },
        });
      } else {
        toast.success(`Request from ${name} declined.`);
      }
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'The request could not be updated.',
      );
    } finally {
      setRowBusy(id, false);
    }
  };

  return (
    <section>
      <h2 className="mb-3 text-lg">
        Join requests{' '}
        <span className="font-sans text-sm font-normal text-gray-500">
          ({joinRequests.length})
        </span>
      </h2>
      {joinRequests.length ? (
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
                  disabled={busy.has(r.id)}
                  onClick={() => decide(r.id, r.user.name, 'REJECT')}
                >
                  <X />
                  Decline
                </Button>
                <Button
                  size="sm"
                  disabled={busy.has(r.id)}
                  onClick={() => decide(r.id, r.user.name, 'APPROVE')}
                >
                  <Check />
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
  );
}
