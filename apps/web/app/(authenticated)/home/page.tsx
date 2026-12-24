'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useRecentAchievements } from '@/hooks/use-achievements';
import { useUser } from '@/hooks/use-auth';
import { useClubs } from '@/hooks/use-clubs';
import { useReadingList } from '@/hooks/use-papers';
import { useSessions } from '@/hooks/use-sessions';
import { useMyWorkspaces } from '@/hooks/use-workspaces';
import { formatSessionTime, kindLabel, roleLabel, timeAgo } from '@/lib/format';
import { Skeleton } from '@/components/ui/skeleton';
import { ClubCard } from '@/components/club-card';
import { SectionTitle } from '@/components/page-header';
import { PaperRow } from '@/components/paper-row';
import { AchievementMark } from '@/components/provenance';
import { LimitedList, RailSection } from '@/components/side-rail';
import { ErrorPanel, StatePanel } from '@/components/state-panel';

const linkClass =
  'shrink-0 text-xs font-semibold text-cedar-700 hover:underline';
const buttonClass =
  'rounded-full bg-foreground px-4 py-2 text-sm font-semibold text-background';

function ContinueReading() {
  const { papers, error } = useReadingList();
  return (
    <section>
      <SectionTitle>Continue reading</SectionTitle>
      {error ? (
        <ErrorPanel error={error} />
      ) : !papers ? (
        <Skeleton className="h-40 rounded-2xl" />
      ) : papers.length ? (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {papers.map((p) => (
            <PaperRow key={p.id} paper={p} showWorkspace />
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          The papers you open in your clubs show up here. Only you see this
          list.
        </p>
      )}
    </section>
  );
}

function MyClubs() {
  const { workspaces, error } = useMyWorkspaces();
  return (
    <section>
      <SectionTitle>My clubs</SectionTitle>
      {error ? (
        <ErrorPanel error={error} />
      ) : !workspaces ? (
        <Skeleton className="h-20 rounded-2xl" />
      ) : workspaces.length ? (
        <ul className="grid gap-3 sm:grid-cols-2">
          {workspaces.map((w) => (
            <li key={w.id}>
              <Link
                href={`/w/${w.slug}`}
                className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 hover:bg-muted/50"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{w.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {kindLabel[w.kind]} · {roleLabel[w.role]}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <StatePanel
          title="You are not in a club yet"
          action={
            <Link href="/clubs" className={buttonClass}>
              Find a club
            </Link>
          }
        >
          A club shares a paper library, sessions and AI reading help.
        </StatePanel>
      )}
    </section>
  );
}

function ClubsToJoin() {
  const { clubs, error } = useClubs({ joinable: 'true', limit: 4 });
  if (clubs?.length === 0) return null; // in every club that can be joined
  return (
    <section>
      <SectionTitle
        action={
          <Link href="/clubs" className={linkClass}>
            All clubs
          </Link>
        }
      >
        Clubs to join
      </SectionTitle>
      {error ? (
        <ErrorPanel error={error} />
      ) : !clubs ? (
        <Skeleton className="h-64 rounded-3xl" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {clubs.map((c) => (
            <ClubCard key={c.id} club={c} />
          ))}
        </div>
      )}
    </section>
  );
}

function ComingUp() {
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

function RecentlyVerified() {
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

export default function HomePage() {
  const { user } = useUser();
  const firstName = user?.name?.split(' ')[0];
  return (
    <div className="space-y-6">
      <h1 className="text-2xl">
        {firstName ? `Welcome back, ${firstName}` : 'Welcome back'}
      </h1>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-8">
          <ContinueReading />
          <MyClubs />
          <ClubsToJoin />
        </div>
        {/* Below the main column on a phone, beside it on a wide screen */}
        <aside className="space-y-3">
          <ComingUp />
          <RecentlyVerified />
        </aside>
      </div>
    </div>
  );
}
