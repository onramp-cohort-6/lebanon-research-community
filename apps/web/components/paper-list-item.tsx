import Link from 'next/link';
import type { PaperCardResponse } from '@repo/contracts';
import { compactNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PaperCover, TopicChip } from '@/components/paper-cover';
import { ReadingListButton } from '@/components/paper-actions';
import { AiMark, PaperTypeMark } from '@/components/provenance';

/** One paper in a list: the papers browser, search results and suggestions. */
export function PaperListItem({
  paper,
  compact = false,
}: {
  paper: PaperCardResponse;
  compact?: boolean;
}) {
  const meta = [
    paper.venue,
    paper.year,
    paper.citationCount !== null
      ? `${compactNumber(paper.citationCount)} citations`
      : null,
  ].filter(Boolean);

  return (
    <article
      className={cn('group relative flex gap-4', compact ? 'py-3' : 'py-3.5')}
    >
      <div
        className={cn(
          'shrink-0 self-stretch overflow-hidden rounded-xl',
          compact ? 'min-h-14 w-20' : 'hidden min-h-28 w-40 sm:block',
        )}
      >
        <PaperCover seed={paper.id} />
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        {!compact && <TopicChip topic={paper.topic} />}
        <h3
          className={cn(
            'leading-snug',
            compact
              ? 'line-clamp-2 font-sans text-sm font-semibold'
              : 'text-base',
          )}
        >
          <Link
            href={`/papers/${paper.id}`}
            className="after:absolute after:inset-0 group-hover:underline"
          >
            {paper.title}
          </Link>
        </h3>
        {!compact && (
          <>
            <p className="truncate text-sm text-muted-foreground">
              {paper.authors
                .slice(0, 3)
                .map((a) => a.name)
                .join(', ')}
              {paper.authors.length > 3 ? ` +${paper.authors.length - 3}` : ''}
            </p>
            {paper.takeaway && (
              <p className="line-clamp-2 text-sm leading-relaxed text-gray-700">
                <AiMark /> {paper.takeaway}
              </p>
            )}
          </>
        )}
        {!compact && (
          <div className="relative z-10 flex items-center justify-between gap-3 pt-1">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <PaperTypeMark type={paper.type} />
              {meta.join(' · ')}
            </p>
            <ReadingListButton paper={paper} />
          </div>
        )}
      </div>
    </article>
  );
}
