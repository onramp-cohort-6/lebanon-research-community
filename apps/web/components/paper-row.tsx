import Link from 'next/link';
import type { WorkspacePaperResponse } from '@repo/contracts';
import { authorLine } from '@/lib/format';
import { DraftMark } from '@/components/provenance';
import { IndexStatus } from '@/components/index-status';
import { StarDisplay } from '@/components/stars';

/** One paper in a list. Links into the reader inside its own workspace. */
export function PaperRow({
  paper,
  showWorkspace = false,
}: {
  paper: WorkspacePaperResponse;
  showWorkspace?: boolean;
}) {
  const href = `/w/${paper.workspace.slug}/papers/${paper.id}`;
  return (
    <li className="group relative flex flex-col gap-2 px-4 py-4 transition-colors hover:bg-muted/60 sm:px-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {showWorkspace && (
          <span className="eyebrow text-cedar-700">{paper.workspace.name}</span>
        )}
        {paper.isDraft && <DraftMark />}
        <IndexStatus index={paper.index} compact />
      </div>
      <Link
        href={href}
        className="font-display text-[17px] leading-snug font-semibold text-ink after:absolute after:inset-0 group-hover:text-cedar-800"
      >
        {paper.title}
      </Link>
      <p className="text-sm text-gray-600">
        {authorLine(paper.authors)}
        {paper.venue && (
          <span className="text-gray-500">
            {' '}
            · {paper.venue}
            {paper.year ? ` ${paper.year}` : ''}
          </span>
        )}
      </p>
      <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500">
        {paper.ratingAverage !== null && (
          <span className="flex items-center gap-1.5">
            <StarDisplay value={paper.ratingAverage} />{' '}
            {paper.ratingAverage.toFixed(1)}
          </span>
        )}
        <span className="flex items-center gap-1">{paper.noteCount} notes</span>
        {paper.collections.map((c) => (
          <span key={c} className="rounded-sm bg-gray-100 px-1.5 py-0.5">
            {c}
          </span>
        ))}
      </div>
    </li>
  );
}
