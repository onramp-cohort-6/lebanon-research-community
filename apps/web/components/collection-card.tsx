import Link from 'next/link';
import type { CollectionResponse } from '@repo/contracts';
import { plural, timeAgo } from '@/lib/format';
import { PaperCover } from '@/components/paper-cover';

/** Reading list tile: up to three paper covers side by side. */
export function CollectionCard({
  collection,
}: {
  collection: CollectionResponse;
}) {
  return (
    <Link
      href={`/library/collections/${collection.id}`}
      className="block rounded-2xl border border-border bg-card p-3 transition-colors hover:border-gray-300"
    >
      <div className="grid h-28 grid-cols-3 gap-1 overflow-hidden rounded-xl bg-muted">
        {collection.preview.map((p) => (
          <PaperCover key={p.id} seed={p.id} pattern={false} />
        ))}
      </div>
      <div className="px-1 pt-3 pb-1">
        <p className="truncate font-semibold">{collection.name}</p>
        <p className="text-xs text-muted-foreground">
          {plural(collection.paperCount, 'paper')} · updated{' '}
          {timeAgo(collection.updatedAt)}
        </p>
      </div>
    </Link>
  );
}
