'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Check, Loader2, Plus, Share2 } from 'lucide-react';
import type { PaperCardResponse } from '@repo/contracts';
import { ApiError } from '@/lib/api';
import {
  setPaperCollections,
  useCollections,
  useRefreshLibrary,
} from '@/hooks/use-collections';
import { plural } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Input } from '@/components/ui/input';

const pill =
  'inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[13px] font-medium tabular-nums transition-colors disabled:opacity-60';

/** Adds a catalog paper to the viewer's reading lists. */
export function ReadingListButton({
  paper,
  size = 'sm',
}: {
  paper: Pick<PaperCardResponse, 'id' | 'viewerCollectionIds'>;
  size?: 'sm' | 'lg';
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const { collections, create } = useCollections();
  const refresh = useRefreshLibrary();
  const current = selected ?? paper.viewerCollectionIds;
  const saved = current.length > 0;

  const apply = async (next: string[], busyKey: string) => {
    const previous = current;
    setSelected(next);
    setBusy(busyKey);
    try {
      const res = await setPaperCollections(paper.id, next);
      setSelected(res.collectionIds);
      void refresh();
      return true;
    } catch (e) {
      setSelected(previous);
      toast.error(
        e instanceof ApiError ? e.message : 'Your library was not updated.',
      );
      return false;
    } finally {
      setBusy(null);
    }
  };

  // Opening the menu on a paper in no list adds it to the Reading list
  const onOpenChange = async (next: boolean) => {
    setOpen(next);
    const defaultId = collections?.find((c) => c.isDefault)?.id;
    if (next && !saved && defaultId) {
      if (await apply([defaultId], defaultId))
        toast.success('Added to your reading list');
    }
  };

  const toggleCollection = (collectionId: string) =>
    apply(
      current.includes(collectionId)
        ? current.filter((x) => x !== collectionId)
        : [...current, collectionId],
      collectionId,
    );

  const onCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    setBusy('new');
    try {
      const created = await create({ name });
      setNewName('');
      await apply([...current, created.id], created.id);
      toast.success(`Added to “${created.name}”`);
    } catch (err) {
      setBusy(null);
      toast.error(
        err instanceof ApiError
          ? err.message
          : 'The list could not be created.',
      );
    }
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        aria-label={
          saved ? 'In your reading lists. Change lists' : 'Add to reading list'
        }
        className={cn(
          pill,
          size === 'lg' && 'h-10 px-4 text-sm',
          saved
            ? 'bg-cedar-50 text-cedar-700'
            : 'text-muted-foreground hover:bg-muted hover:text-foreground',
        )}
      >
        {saved ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
        {saved ? 'In reading list' : 'Reading list'}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 rounded-2xl p-2">
        <p className="px-2 pt-1 pb-2 text-xs font-medium text-muted-foreground">
          Add to…
        </p>
        <ul className="max-h-64 overflow-y-auto">
          {collections?.map((c) => {
            const on = current.includes(c.id);
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => toggleCollection(c.id)}
                  className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left text-sm hover:bg-muted"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{c.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {plural(c.paperCount, 'paper')}
                    </span>
                  </span>
                  {busy === c.id ? (
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  ) : (
                    <span
                      className={cn(
                        'flex h-5 w-5 items-center justify-center rounded-full border',
                        on
                          ? 'border-cedar-500 bg-cedar-500 text-white'
                          : 'border-gray-300',
                      )}
                    >
                      {on && <Check className="h-3 w-3" />}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
        <form
          onSubmit={onCreate}
          className="mt-1 flex items-center gap-2 border-t border-border px-1 pt-2"
        >
          <Plus className="h-4 w-4 shrink-0 text-muted-foreground" />
          <label htmlFor={`new-col-${paper.id}`} className="sr-only">
            New list name
          </label>
          <Input
            id={`new-col-${paper.id}`}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New list"
            className="h-8 border-0 bg-transparent px-1 shadow-none focus-visible:ring-0"
            maxLength={60}
          />
          {busy === 'new' && <Loader2 className="h-4 w-4 animate-spin" />}
        </form>
      </PopoverContent>
    </Popover>
  );
}

export function ShareButton({
  path,
  title,
  size = 'sm',
}: {
  path: string;
  title: string;
  size?: 'sm' | 'lg';
}) {
  const share = async () => {
    const url = `${window.location.origin}${path}`;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
      } else {
        await navigator.clipboard.writeText(url);
        toast.success('Link copied');
      }
    } catch {
      // Share sheet dismissed: nothing to do
    }
  };
  return (
    <button
      type="button"
      onClick={share}
      className={cn(
        pill,
        size === 'lg' && 'h-10 px-4 text-sm',
        'text-muted-foreground hover:bg-muted hover:text-foreground',
      )}
      aria-label="Share"
    >
      <Share2 className={size === 'lg' ? 'h-4 w-4' : 'h-3.5 w-3.5'} />
      <span className={size === 'lg' ? '' : 'hidden sm:inline'}>Share</span>
    </button>
  );
}
