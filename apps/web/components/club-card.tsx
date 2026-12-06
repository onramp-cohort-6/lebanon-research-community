import Link from 'next/link';
import type { ClubCardResponse } from '@repo/contracts';
import { MapPin, Users } from 'lucide-react';
import { joinPolicyLabel, kindLabel } from '@/lib/format';
import { topicFor } from '@/lib/topics';
import { cn } from '@/lib/utils';
import { PaperCover } from '@/components/paper-cover';
import { StarDisplay } from '@/components/stars';

/** Public directory card: name, tags, rating, policy. Never papers. */
export function ClubCard({
  club,
  rank,
  className,
}: {
  club: ClubCardResponse;
  rank?: number;
  className?: string;
}) {
  return (
    <article
      className={cn(
        'group card-lift relative flex flex-col overflow-hidden rounded-3xl border border-border bg-card',
        className,
      )}
    >
      <div className="relative h-20 overflow-hidden">
        <PaperCover
          seed={club.id}
          topic={topicFor(club.subtopics)}
          className="transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-3">
          <span className="rounded-full bg-black/40 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur">
            {rank !== undefined ? `#${rank} · ` : ''}
            {kindLabel[club.kind]}
          </span>
          <span className="rounded-2xl bg-card/95 px-2.5 py-1 text-right shadow-sm backdrop-blur">
            <span className="block font-display text-lg leading-none font-bold tabular-nums">
              {club.score.toFixed(2)}
            </span>
            <span className="text-[9px] font-semibold tracking-wide text-muted-foreground uppercase">
              score
            </span>
          </span>
        </div>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="mb-1 text-base">
          <Link
            href={`/clubs/${club.slug}`}
            className="after:absolute after:inset-0"
          >
            {club.name}
          </Link>
        </h3>
        <p className="mb-3 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
          {club.description}
        </p>
        <div className="mt-auto space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {club.subtopics.map((t) => (
              <span
                key={t}
                className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium"
              >
                {t}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border pt-2.5 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <StarDisplay value={club.ratingAverage} />
              {club.ratingCount > 0
                ? `${club.ratingAverage?.toFixed(1)} (${club.ratingCount})`
                : 'New'}
            </span>
            <span className="flex items-center gap-1">
              <Users className="h-3.5 w-3.5" />
              {club.memberCount} members
            </span>
            <span className="flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" />
              {club.city ?? 'Online'}
            </span>
            <span className="ml-auto font-semibold text-foreground">
              {joinPolicyLabel[club.joinPolicy]}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}
