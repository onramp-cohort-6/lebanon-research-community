import Link from 'next/link';
import { AlertTriangle, Check, ExternalLink, X } from 'lucide-react';
import type { PaperReviewResponse } from '@repo/contracts';
import { formatDate, timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Mark } from '@/components/provenance';
import { ResearcherAvatar } from '@/components/researcher-avatar';

const REVIEW_AFTER_MS = 3 * 24 * 60 * 60 * 1000;

/** Why the author check could not decide on its own. */
function whyUnclear({ paper, suggestedPosition }: PaperReviewResponse): string {
  if (!paper.authors.length) return 'This paper’s record lists no authors';
  const author = paper.authors.find((a) => a.position === suggestedPosition);
  if (!author) return 'No author has a name like theirs';
  if (author.account)
    return `${author.account.name} already has the author “${author.name}”`;
  return `Closest author: “${author.name}”`;
}

export function PaperReviewCard({
  item,
  isOwn,
  onAccept,
  onRefuse,
}: {
  item: PaperReviewResponse;
  isOwn: boolean;
  onAccept: () => void;
  onRefuse: () => void;
}) {
  const { paper, submitter } = item;
  const original = paper.doi
    ? { label: paper.doi, url: `https://doi.org/${paper.doi}` }
    : {
        label: `arXiv:${paper.arxivId}`,
        url: `https://arxiv.org/abs/${paper.arxivId}`,
      };
  const holder = paper.authors.find(
    (a) => a.position === item.suggestedPosition,
  )?.account;
  const late =
    !item.decision &&
    Date.now() - new Date(item.createdAt).getTime() > REVIEW_AFTER_MS;

  return (
    <li className="space-y-4 rounded-2xl border border-border bg-card p-4">
      <div className="flex items-start gap-3">
        <ResearcherAvatar name={submitter.name} />
        <div className="min-w-0 flex-1">
          <Link
            href={`/community/${submitter.id}`}
            className="font-semibold hover:underline"
          >
            {submitter.name}
          </Link>
          <p className="truncate text-sm text-muted-foreground">
            {[submitter.headline, submitter.affiliation]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <span
          className={cn(
            'shrink-0 text-xs',
            late ? 'font-medium text-error-dark' : 'text-muted-foreground',
          )}
        >
          {item.decision
            ? formatDate(item.createdAt)
            : `Sent ${timeAgo(item.createdAt)}`}
        </span>
      </div>

      <div className="space-y-1.5">
        <Link
          href={`/papers/${paper.id}`}
          className="font-display text-lg leading-snug font-semibold hover:underline"
        >
          {paper.title}
        </Link>
        <p className="text-xs text-muted-foreground">
          {[paper.venue, paper.year].filter(Boolean).join(' · ')}
        </p>
        <p className="text-sm">
          {paper.authors.map((a, i) => (
            <span key={a.position}>
              {i > 0 && ', '}
              <span
                className={cn(
                  a.position === item.suggestedPosition && 'font-semibold',
                )}
              >
                {a.name}
              </span>
            </span>
          ))}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {!item.decision && (
          <Mark tone="pending" icon={AlertTriangle}>
            {whyUnclear(item)}
          </Mark>
        )}
        {!item.decision && holder && (
          <Link
            href={`/community/${holder.id}`}
            className="text-xs font-medium text-cedar-700 hover:underline"
          >
            See the profile that has it now
          </Link>
        )}
        <a
          href={original.url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-0.5 text-xs font-medium text-cedar-700 hover:bg-muted"
        >
          <ExternalLink className="h-3 w-3" /> {original.label}
        </a>
      </div>

      <div className="border-t border-border pt-4 text-sm">
        {item.decision ? (
          <div className="space-y-2">
            <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
              <Mark
                tone={item.decision === 'ACCEPTED' ? 'verified' : 'rejected'}
                icon={item.decision === 'ACCEPTED' ? Check : X}
              >
                {item.decision === 'ACCEPTED' ? 'Accepted' : 'Refused'}
              </Mark>
              {item.decidedBy && `by ${item.decidedBy.name}`}
              {item.decidedAt && ` ${timeAgo(item.decidedAt)}`}
            </p>
            {item.note && (
              <p className="border-l-2 border-error/40 pl-3 text-error-dark">
                {item.note}
              </p>
            )}
          </div>
        ) : isOwn ? (
          <p className="text-muted-foreground">
            This is your own paper. Another platform admin decides.
          </p>
        ) : (
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="outline"
              className="rounded-full bg-card"
              onClick={onRefuse}
            >
              <X className="h-4 w-4" /> Refuse
            </Button>
            <Button className="rounded-full" onClick={onAccept}>
              <Check className="h-4 w-4" /> Accept
            </Button>
          </div>
        )}
      </div>
    </li>
  );
}
