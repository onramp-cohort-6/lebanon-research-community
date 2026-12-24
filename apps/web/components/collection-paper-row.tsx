import Link from 'next/link';
import { ArrowDown, ArrowUp, ExternalLink, X } from 'lucide-react';
import type { CollectionPaper } from '@repo/contracts';
import { authorLine, timeAgo } from '@/lib/format';
import { Button } from '@/components/ui/button';

/**
 * One paper of a reading list, with its move and remove buttons. It opens in a
 * club the reader is in, else at its source.
 */
export function CollectionPaperRow({
  paper,
  first,
  last,
  disabled,
  onMove,
  onRemove,
}: {
  paper: CollectionPaper;
  first: boolean;
  last: boolean;
  disabled: boolean;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}) {
  const [copy] = paper.workspaceCopies;
  const source = paper.arxivId
    ? `https://arxiv.org/abs/${paper.arxivId}`
    : paper.doi
      ? `https://doi.org/${paper.doi}`
      : null;
  const meta = [
    paper.venue,
    paper.year,
    `added ${timeAgo(paper.addedAt)}`,
  ].filter(Boolean);

  return (
    <li className="flex items-start gap-3 px-4 py-3.5">
      <div className="min-w-0 flex-1 space-y-1">
        <h2 className="text-base leading-snug">
          {copy ? (
            <Link
              href={`/w/${copy.workspaceSlug}/papers/${copy.workspacePaperId}`}
              className="hover:underline"
            >
              {paper.title}
            </Link>
          ) : source ? (
            <a
              href={source}
              target="_blank"
              rel="noreferrer"
              className="hover:underline"
            >
              {paper.title} <ExternalLink className="inline h-3.5 w-3.5" />
            </a>
          ) : (
            paper.title
          )}
        </h2>
        {paper.authors.length > 0 && (
          <p className="truncate text-sm text-muted-foreground">
            {authorLine(paper.authors, 4)}
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          {meta.join(' · ')}
          {copy && ` · in ${copy.workspaceName}`}
        </p>
      </div>
      <div className="flex shrink-0 gap-1">
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Move up: ${paper.title}`}
          title="Move up"
          disabled={disabled || first}
          onClick={() => onMove(-1)}
        >
          <ArrowUp className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Move down: ${paper.title}`}
          title="Move down"
          disabled={disabled || last}
          onClick={() => onMove(1)}
        >
          <ArrowDown className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Remove from this list"
          title="Remove from this list"
          disabled={disabled}
          onClick={onRemove}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
    </li>
  );
}
