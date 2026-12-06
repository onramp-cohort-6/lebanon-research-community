import Link from 'next/link';
import type { PaperCardResponse } from '@repo/contracts';
import { plural } from '@/lib/format';
import { PaperCover, TopicChip } from '@/components/paper-cover';
import { ReadingListButton } from '@/components/paper-actions';

/** Compact paper tile for grids: reading lists and similar papers. */
export function PaperTile({ paper }: { paper: PaperCardResponse }) {
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-gray-300">
      <div className="h-28 overflow-hidden">
        <PaperCover seed={paper.id} />
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <TopicChip topic={paper.topic} />
        <h3 className="line-clamp-2 text-base leading-snug">
          <Link
            href={`/papers/${paper.id}`}
            className="after:absolute after:inset-0"
          >
            {paper.title}
          </Link>
        </h3>
        <p className="line-clamp-2 text-sm text-muted-foreground">
          {paper.takeaway}
        </p>
        <div className="relative z-10 mt-auto flex items-center justify-between pt-2">
          <span className="text-xs text-muted-foreground">
            {paper.postCount > 0
              ? plural(paper.postCount, 'post')
              : (paper.venue ?? 'Preprint')}
          </span>
          <ReadingListButton paper={paper} />
        </div>
      </div>
    </article>
  );
}
