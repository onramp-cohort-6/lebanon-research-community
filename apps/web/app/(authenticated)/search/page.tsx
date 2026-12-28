'use client';

import Link from 'next/link';
import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { usePaperSearch } from '@/hooks/use-feed';
import { useClubs } from '@/hooks/use-clubs';
import { useInstitutionSearch } from '@/hooks/use-institutions';
import { useResearchers } from '@/hooks/use-researchers';
import { Building2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { ClubCard } from '@/components/club-card';
import { PaperResults } from '@/components/paper-results';
import { ResearcherAvatar } from '@/components/researcher-avatar';
import { ErrorPanel, StatePanel } from '@/components/state-panel';
import { ShowMore } from '@/components/connection-person-row';

const TABS = ['papers', 'people', 'clubs', 'institutions'] as const;
type Tab = (typeof TABS)[number];

function Results() {
  const router = useRouter();
  const params = useSearchParams();
  const q = params.get('q')?.trim() ?? '';
  const raw = params.get('tab');
  const tab = TABS.find((t) => t === raw) ?? 'papers';
  const papers = usePaperSearch({ q, meaning: 'true' }, q.length > 0);
  const people = useResearchers({ q }, q.length > 0);
  const clubs = useClubs({ q, limit: 50 }, q.length > 0);
  const institutions = useInstitutionSearch(q);

  const counts: Record<Tab, number | string | undefined> = {
    papers: papers.hasMore
      ? `${papers.papers?.length}+`
      : papers.papers?.length,
    people: q ? people.total : undefined,
    clubs: q ? clubs.total : undefined,
    institutions: institutions.institutions?.length,
  };

  if (!q) {
    return (
      <StatePanel kind="no-results" title="Search CedarScholar">
        Type in the search box at the top to find papers, researchers, clubs and
        institutions.
      </StatePanel>
    );
  }

  const loading = <Skeleton className="mt-5 h-40 rounded-2xl" />;
  const empty = (what: string) => (
    <p className="py-10 text-center text-sm text-muted-foreground">
      No {what} match “{q}”. Try fewer or different words.
    </p>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl">
        Results for <span className="text-muted-foreground">“{q}”</span>
      </h1>
      <div
        role="tablist"
        aria-label="Result type"
        className="flex gap-6 overflow-x-auto border-b border-border"
      >
        {TABS.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() =>
              router.replace(`/search?q=${encodeURIComponent(q)}&tab=${t}`, {
                scroll: false,
              })
            }
            className={cn(
              '-mb-px border-b-2 pb-2.5 text-sm font-semibold capitalize transition-colors',
              tab === t
                ? 'border-foreground text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {t}
            {counts[t] !== undefined && (
              <span className="ml-1.5 font-normal text-muted-foreground">
                {counts[t]}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === 'papers' && (
        <PaperResults feed={papers} empty={empty('papers')} />
      )}

      {tab === 'people' &&
        (people.error && !people.researchers?.length ? (
          <ErrorPanel error={people.error} />
        ) : people.isLoading && !people.researchers ? (
          loading
        ) : people.researchers &&
          (people.researchers.length > 0 || people.hasMore) ? (
          <div className="space-y-3">
            <ul className="divide-y divide-border">
              {people.researchers.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`/community/${r.id}`}
                    className="flex items-center gap-3 py-3 hover:opacity-80"
                  >
                    <ResearcherAvatar name={r.name} />
                    <span className="min-w-0">
                      <span className="block font-semibold">{r.name}</span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {r.headline}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <ShowMore
              shown={people.researchers.length}
              total={people.total}
              hasMore={people.hasMore}
              loading={people.loadingMore}
              onClick={people.showMore}
            />
            {people.error && (
              <p role="alert" className="text-center text-sm text-error">
                More researchers could not load.{' '}
                <button
                  type="button"
                  className="underline"
                  onClick={people.retry}
                >
                  Try again
                </button>
              </p>
            )}
          </div>
        ) : (
          empty('researchers')
        ))}

      {tab === 'clubs' &&
        (clubs.error ? (
          <ErrorPanel error={clubs.error} />
        ) : !clubs.clubs ? (
          loading
        ) : clubs.clubs.length ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              {clubs.clubs.map((club) => (
                <ClubCard key={club.id} club={club} />
              ))}
            </div>
            {clubs.total !== undefined && clubs.total > clubs.clubs.length && (
              <p className="text-center text-sm text-muted-foreground">
                Showing the first {clubs.clubs.length} of {clubs.total} clubs.
                Add a word to narrow the search.
              </p>
            )}
          </>
        ) : (
          empty('clubs')
        ))}

      {tab === 'institutions' &&
        (institutions.error ? (
          <ErrorPanel error={institutions.error} />
        ) : !institutions.institutions ? (
          loading
        ) : institutions.institutions.length ? (
          <ul className="divide-y divide-border">
            {institutions.institutions.map((i) => (
              <li key={i.id}>
                <Link
                  href={`/community?organizationId=${i.id}`}
                  className="flex items-center gap-3 py-3 hover:opacity-80"
                >
                  <Building2 className="h-5 w-5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0">
                    <span className="block font-semibold">{i.name}</span>
                    <span className="block text-sm text-muted-foreground">
                      {i.shortName}: see its researchers
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          empty('institutions')
        ))}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense>
      <Results />
    </Suspense>
  );
}
