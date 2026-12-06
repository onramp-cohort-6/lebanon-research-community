import {
  BadgeCheck,
  Clock3,
  FileLock2,
  Quote,
  ShieldX,
  UserPen,
  Zap,
} from 'lucide-react';
import type { AchievementStatus, Citation } from '@repo/contracts';
import { cn } from '@/lib/utils';

/**
 * Provenance marks: one visual language for "where does this come from?".
 * Verified achievements, AI citations, private drafts and cached AI output
 * all use the same mono chip, so readers learn to look for it.
 */
const tones = {
  verified: 'border-cedar-300 bg-cedar-50 text-cedar-800',
  pending: 'border-border bg-muted text-muted-foreground',
  neutral: 'border-border bg-gray-100 text-gray-600',
  rejected: 'border-error/25 bg-error-light text-error-dark',
  sea: 'border-cedar-700/25 bg-cedar-50 text-cedar-800',
} as const;

export function Mark({
  tone,
  icon: Icon,
  children,
  className,
  title,
}: {
  tone: keyof typeof tones;
  icon?: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <span className={cn('provenance', tones[tone], className)} title={title}>
      {Icon && <Icon className="h-3 w-3 shrink-0" />}
      {children}
    </span>
  );
}

export function AchievementMark({
  status,
  org,
}: {
  status: AchievementStatus;
  org?: string | null;
}) {
  switch (status) {
    case 'VERIFIED':
      return (
        <Mark tone="verified" icon={BadgeCheck}>
          Verified{org ? ` · ${org}` : ''}
        </Mark>
      );
    case 'PENDING':
      return (
        <Mark tone="pending" icon={Clock3}>
          Awaiting {org ?? 'review'}
        </Mark>
      );
    case 'REJECTED':
      return (
        <Mark tone="rejected" icon={ShieldX}>
          Not verified
        </Mark>
      );
    default:
      return (
        <Mark tone="neutral" icon={UserPen}>
          Self-reported
        </Mark>
      );
  }
}

export function DraftMark() {
  return (
    <Mark
      tone="neutral"
      icon={FileLock2}
      title="Unpublished. Only members of this workspace can see it."
    >
      Private draft
    </Mark>
  );
}

export function CachedMark() {
  return (
    <Mark
      tone="neutral"
      icon={Zap}
      title="Generated earlier for this workspace; opening it again is free."
    >
      Cached
    </Mark>
  );
}

export function CitationMark({
  citation,
  onSelect,
}: {
  citation: Citation;
  onSelect?: (c: Citation) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect?.(citation)}
      className={cn(
        'provenance cursor-pointer align-[1px] transition-colors hover:bg-cedar-100',
        tones.sea,
      )}
      aria-label={`Show section ${citation.sectionNumber} in the paper`}
    >
      <Quote className="h-2.5 w-2.5" />§{citation.sectionNumber}
    </button>
  );
}

/** Marks any text written by the model, so readers know to check the sources. */
export function AiMark({
  children = 'AI-generated',
}: {
  children?: React.ReactNode;
}) {
  return <Mark tone="sea">{children}</Mark>;
}
