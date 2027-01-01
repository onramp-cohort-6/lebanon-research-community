import {
  BadgeCheck,
  Clock3,
  FileLock2,
  Quote,
  ShieldX,
  UserPen,
} from 'lucide-react';
import type { AchievementStatus, Citation, PaperType } from '@repo/contracts';
import { paperTypeLabel } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * Provenance marks: one visual language for "where does this come from?".
 * Verified achievements, AI citations and private drafts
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

/** Whether a paper was reviewed. Nothing when we do not know what it is. */
export function PaperTypeMark({ type }: { type: PaperType | null }) {
  const label = type && paperTypeLabel[type];
  return label ? <Mark tone="neutral">{label}</Mark> : null;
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
export function AiMark() {
  return <Mark tone="sea">AI-generated</Mark>;
}
