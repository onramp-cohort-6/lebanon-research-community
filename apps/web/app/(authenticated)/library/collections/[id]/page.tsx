'use client';

import Link from 'next/link';
import { use, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowLeft } from 'lucide-react';
import { useCollection } from '@/hooks/use-collections';
import { ApiError } from '@/lib/api';
import { plural, timeAgo } from '@/lib/format';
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
import { CollectionPaperRow } from '@/components/collection-paper-row';
import { ErrorPanel, StatePanel } from '@/components/state-panel';

export default function ReadingListPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { collection, error, isLoading, remove, reorder, removePaper } =
    useCollection(id);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  if (error) return <ErrorPanel error={error} />;
  if (isLoading || !collection)
    return <Skeleton className="h-72 rounded-2xl" />;

  const onDelete = async () => {
    try {
      await remove();
      toast.success(`Deleted “${collection.name}”`);
      router.replace('/library?tab=lists');
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'The list could not be deleted.',
      );
    }
  };

  // One change at a time, so two orders cannot cross on the way
  const move = async (index: number, by: -1 | 1) => {
    const order = collection.papers.map((p) => p.id);
    const [paperId] = order.splice(index, 1);
    if (!paperId) return;
    order.splice(index + by, 0, paperId);
    setBusy(true);
    try {
      await reorder(order);
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'The order was not saved.',
      );
    } finally {
      setBusy(false);
    }
  };

  const drop = async (paperId: string) => {
    setBusy(true);
    try {
      await removePaper(paperId);
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'The paper was not removed.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <Link
        href="/library?tab=lists"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Library
      </Link>

      <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <p className="eyebrow">Reading list</p>
          <h1 className="text-2xl">{collection.name}</h1>
          <p className="text-sm text-muted-foreground">
            {plural(collection.paperCount, 'paper')} · updated{' '}
            {timeAgo(collection.updatedAt)}
            {collection.description && ` · ${collection.description}`}
          </p>
        </div>
        {!collection.isDefault && (
          <Button
            variant="ghost"
            className="rounded-full text-error hover:bg-error-light hover:text-error"
            onClick={() => setConfirming(true)}
          >
            Delete list
          </Button>
        )}
      </header>

      {collection.papers.length ? (
        <ol className="max-w-3xl divide-y divide-border rounded-2xl border border-border bg-card">
          {collection.papers.map((p, i) => (
            <CollectionPaperRow
              key={p.id}
              paper={p}
              first={i === 0}
              last={i === collection.papers.length - 1}
              disabled={busy}
              onMove={(by) => move(i, by)}
              onRemove={() => drop(p.id)}
            />
          ))}
        </ol>
      ) : (
        <StatePanel title="This list is empty">
          Find one in Papers, or open one in a club, and choose “Reading list”
          to add it here.
        </StatePanel>
      )}

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">
              Delete “{collection.name}”?
            </DialogTitle>
            <DialogDescription>
              Only the list is deleted. Its papers stay in your other lists.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="ghost"
              className="rounded-full"
              onClick={() => setConfirming(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              className="rounded-full"
              onClick={onDelete}
            >
              Delete list
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
