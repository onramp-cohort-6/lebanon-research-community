'use client';

import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { ChevronDown, Loader2, Search, UserPlus, X } from 'lucide-react';
import { useUser } from '@/hooks/use-auth';
import { useOrganizationAdmins } from '@/hooks/use-organization-admins';
import { useResearchers } from '@/hooks/use-researchers';
import { ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SectionTitle } from '@/components/page-header';
import { ResearcherAvatar } from '@/components/researcher-avatar';
import { ErrorPanel } from '@/components/state-panel';

const MAX_ADMINS = 20;

/** Researchers matching the search who are not admins yet. */
function AddAdmin({
  adminIds,
  disabled,
  onAdd,
}: {
  adminIds: string[];
  disabled: boolean;
  onAdd: (id: string, name: string) => Promise<void>;
}) {
  const [q, setQ] = useState('');
  const term = q.trim();
  const searching = term.length >= 2;
  const { researchers, error, isLoading, hasMore, showMore } = useResearchers(
    { q: term },
    searching,
  );
  const found = researchers?.filter((r) => !adminIds.includes(r.id));

  return (
    <div className="space-y-2 border-t border-border pt-3">
      <Label htmlFor="admin-q">Add an admin</Label>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          id="admin-q"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search researchers by name"
          className="pl-9"
        />
      </div>
      {searching &&
        (error ? (
          <p className="text-sm text-error">The search failed. Try again.</p>
        ) : isLoading || !found ? (
          <Skeleton className="h-10 rounded-xl" />
        ) : found.length || hasMore ? (
          <ul className="max-h-72 divide-y divide-border overflow-y-auto">
            {found.map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-2 text-sm">
                <ResearcherAvatar name={r.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{r.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {r.headline}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  disabled={disabled}
                  onClick={async () => {
                    await onAdd(r.id, r.name);
                    setQ('');
                  }}
                >
                  <UserPlus className="h-4 w-4" /> Add
                </Button>
              </li>
            ))}
            {hasMore && (
              <li className="py-2">
                <Button variant="ghost" size="sm" onClick={showMore}>
                  <ChevronDown className="h-4 w-4" /> Show more
                </Button>
              </li>
            )}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Nobody else matches.</p>
        ))}
    </div>
  );
}

/**
 * The admins of the whole institution, for one of them (task-55). `onLeft`
 * runs after you remove yourself.
 */
export function InstitutionAdmins({
  institutionId,
  institutionName,
  onLeft,
}: {
  institutionId: string;
  institutionName: string;
  onLeft: () => void;
}) {
  const { user } = useUser();
  const { admins, error, isLoading, save, reload } =
    useOrganizationAdmins(institutionId);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const ids = admins?.map((a) => a.id) ?? [];

  const change = async (userIds: string[], done: string) => {
    setBusy(true);
    try {
      await save({ userIds, previousUserIds: ids });
      toast.success(done);
      return true;
    } catch (e) {
      // Someone else changed the list: show it as it is now
      if (e instanceof ApiError && e.status === 409) await reload();
      toast.error(
        e instanceof ApiError
          ? e.message
          : 'The admins were not saved. Try again.',
      );
      return false;
    } finally {
      setBusy(false);
    }
  };
  const without = (id: string) => ids.filter((i) => i !== id);

  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <SectionTitle>Admins</SectionTitle>
      <p className="text-sm text-muted-foreground">
        Admins of all of {institutionName} verify achievements and choose who
        else is an admin.
      </p>
      {error ? (
        <ErrorPanel error={error} />
      ) : isLoading || !admins ? (
        <Skeleton className="h-24 rounded-xl" />
      ) : (
        <>
          <ul className="divide-y divide-border">
            {admins.map((a) => (
              <li key={a.id} className="flex items-center gap-3 py-2 text-sm">
                <ResearcherAvatar name={a.name || a.email} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    <Link
                      href={`/community/${a.id}`}
                      className="hover:underline"
                    >
                      {a.name || a.email}
                    </Link>
                    {a.id === user?.id && ' (you)'}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {a.email}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="rounded-full"
                  aria-label={`Remove ${a.name || a.email}`}
                  disabled={busy || admins.length === 1}
                  onClick={() =>
                    a.id === user?.id
                      ? setLeaving(true)
                      : void change(
                          without(a.id),
                          `${a.name || a.email} is no longer an admin.`,
                        )
                  }
                >
                  <X className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
          {admins.length < MAX_ADMINS && (
            <AddAdmin
              adminIds={ids}
              disabled={busy}
              onAdd={async (id, name) => {
                await change([...ids, id], `${name} is now an admin.`);
              }}
            />
          )}
        </>
      )}

      <Dialog open={leaving} onOpenChange={(o) => !busy && setLeaving(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Stop being an admin?</DialogTitle>
            <DialogDescription>
              You will no longer manage {institutionName}. Only another of its
              admins can add you again.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setLeaving(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={busy || !user}
              onClick={async () => {
                if (!user) return;
                const left = await change(
                  without(user.id),
                  `You are no longer an admin of ${institutionName}.`,
                );
                setLeaving(false);
                if (left) onLeft();
              }}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <X className="h-4 w-4" />
              )}
              Remove me
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
