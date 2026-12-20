import Link from 'next/link';
import type { PostAttachment } from '@repo/contracts';
import { achievementTypeLabel, formatSessionTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PaperCover } from '@/components/paper-cover';
import { AchievementMark } from '@/components/provenance';

const frame =
  'relative z-10 flex gap-3 overflow-hidden rounded-xl border border-border bg-background/60 transition-colors hover:border-gray-400';

export function PostAttachmentView({
  attachment,
}: {
  attachment: PostAttachment;
}) {
  if (attachment.type === 'PAPER') {
    const p = attachment.paper;
    return (
      <Link href={`/papers/${p.id}`} className={frame}>
        <div className="w-24 shrink-0 self-stretch sm:w-32">
          <PaperCover seed={p.id} />
        </div>
        <div className="min-w-0 space-y-0.5 py-2.5 pr-3">
          <p className="eyebrow">
            Paper{p.venue ? ` · ${p.venue}` : ''}
            {p.year ? ` ${p.year}` : ''}
          </p>
          <p className="line-clamp-2 font-display text-[15px] leading-snug font-semibold">
            {p.title}
          </p>
          <p className="line-clamp-1 text-sm text-muted-foreground">
            {p.takeaway}
          </p>
        </div>
      </Link>
    );
  }
  if (attachment.type === 'SESSION') {
    const s = attachment.session;
    const t = formatSessionTime(s.startsAt);
    return (
      <Link href={`/w/${s.workspace.slug}`} className={cn(frame, 'p-2.5')}>
        <span className="flex h-14 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-muted">
          <span className="font-display text-lg leading-none font-bold">
            {t.day}
          </span>
          <span className="text-[10px] text-muted-foreground uppercase">
            {t.month}
          </span>
        </span>
        <span className="min-w-0 space-y-0.5">
          <span className="eyebrow block">Session · {s.workspace.name}</span>
          <span className="line-clamp-1 block font-semibold">{s.title}</span>
          <span className="block text-sm text-muted-foreground">
            {t.weekdayTime} · {s.location ?? 'Online'}
          </span>
        </span>
      </Link>
    );
  }
  const a = attachment.achievement;
  return (
    <div className={cn(frame, 'p-3')}>
      <div className="min-w-0 space-y-1.5">
        <p className="eyebrow">
          {achievementTypeLabel[a.type]} · {a.year}
        </p>
        <p className="font-display text-[15px] leading-snug font-semibold">
          {a.title}
        </p>
        <AchievementMark status={a.status} org={a.institution} />
      </div>
    </div>
  );
}
