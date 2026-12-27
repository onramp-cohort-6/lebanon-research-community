'use client';

import Link from 'next/link';
import { useRecentAchievements } from '@/hooks/use-achievements';
import { useSessions } from '@/hooks/use-sessions';
import { formatSessionTime, timeAgo } from '@/lib/format';
import { Skeleton } from '@/components/ui/skeleton';
import { AchievementMark } from '@/components/provenance';
import { LimitedList, RailSection } from '@/components/side-rail';

/** The next sessions of the reader's clubs: beside home and the feed. */
export function ComingUp() {
  const { sessions, error } = useSessions();
  return (
    <RailSection title="Coming up in your clubs">
      {error ? (
        <p className="text-sm text-error">{error.message}</p>
      ) : !sessions ? (
        <Skeleton className="h-20 rounded-xl" />
      ) : sessions.length ? (
        <LimitedList
          items={sessions}
          limit={2}
          noun="sessions"
          className="divide-y divide-border"
          render={(s) => {
            const t = formatSessionTime(s.startsAt);
            return (
              <li key={s.id}>
                <Link
                  href={`/w/${s.workspace.slug}`}
                  className="flex gap-3 py-2 hover:opacity-80"
                >
                  <span className="w-9 shrink-0 text-center">
                    <span className="block font-display text-base leading-none font-bold">
                      {t.day}
                    </span>
                    <span className="text-[10px] text-muted-foreground uppercase">
                      {t.month}
                    </span>
                  </span>
                  <span className="min-w-0">
                    <span className="line-clamp-1 text-[13px] leading-snug font-medium">
                      {s.title}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {s.workspace.name}
                    </span>
                  </span>
                </Link>
              </li>
            );
          }}
        />
      ) : (
        <p className="text-sm text-muted-foreground">Nothing scheduled yet.</p>
      )}
    </RailSection>
  );
}

/** What institutions verified last, across the community. */
export function RecentlyVerified() {
  const { achievements, error } = useRecentAchievements();
  return (
    <RailSection title="Recently verified">
      {error ? (
        <p className="text-sm text-error">{error.message}</p>
      ) : !achievements ? (
        <Skeleton className="h-32 rounded-xl" />
      ) : achievements.length ? (
        <ul className="divide-y divide-border">
          {achievements.map((a) => (
            <li key={a.id} className="space-y-1 py-2.5">
              <AchievementMark
                status={a.status}
                org={a.institution?.shortName ?? a.institution?.name}
              />
              <p className="line-clamp-2 text-[13px] leading-snug font-medium">
                {a.title}
              </p>
              <p className="text-xs text-muted-foreground">
                <Link
                  href={`/community/${a.owner.id}`}
                  className="font-medium text-cedar-700 hover:underline"
                >
                  {a.owner.name}
                </Link>
                {a.verifiedAt && ` · ${timeAgo(a.verifiedAt)}`}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          No achievement has been verified yet.
        </p>
      )}
    </RailSection>
  );
}
