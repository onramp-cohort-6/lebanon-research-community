'use client';

import { useDeferredValue, useState } from 'react';
import type { ClubListRequest, JoinPolicy } from '@repo/contracts';
import { useClubs } from '@/hooks/use-clubs';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PageHeader } from '@/components/page-header';
import { ClubCard } from '@/components/club-card';
import { CreateClubDialog } from '@/components/create-club-dialog';
import { RankingExplainer } from '@/components/ranking-explainer';
import { FieldSelect } from '@/components/field-select';
import { FilterSelect, SearchFilterBar } from '@/components/search-filter-bar';
import { ErrorPanel, StatePanel } from '@/components/state-panel';
import { joinPolicyLabel } from '@/lib/format';

const JOIN_POLICIES = (Object.keys(joinPolicyLabel) as JoinPolicy[]).map(
  (value) => ({ value, label: joinPolicyLabel[value] }),
);

export default function ClubsPage() {
  const [q, setQ] = useState('');
  const [joinPolicy, setJoinPolicy] = useState<JoinPolicy | undefined>();
  const [subtopic, setSubtopic] = useState<string | undefined>();
  const [sort, setSort] =
    useState<NonNullable<ClubListRequest['sort']>>('score');
  const deferredQ = useDeferredValue(q);
  const { clubs, total, platformAverage, error, isLoading } = useClubs({
    q: deferredQ,
    joinPolicy,
    subtopic,
    sort,
  });

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Research clubs and labs"
        title="Find your reading group"
        description="Every club keeps a shared paper library, regular sessions and member ratings. Only active members can rate, and admins cannot rate their own club."
        actions={
          <>
            <RankingExplainer platformAverage={platformAverage} />
            <CreateClubDialog />
          </>
        }
      />

      <SearchFilterBar
        id="club-q"
        label="Search clubs"
        placeholder="Search by name or topic"
        value={q}
        onChange={setQ}
        activeFilters={[subtopic, joinPolicy].filter(Boolean).length}
        onClearFilters={() => {
          setSubtopic(undefined);
          setJoinPolicy(undefined);
        }}
      >
        <FieldSelect id="club-field" value={subtopic} onChange={setSubtopic} />
        <FilterSelect
          id="club-policy"
          label="Join policy"
          allLabel="Any join policy"
          options={JOIN_POLICIES}
          value={joinPolicy}
          onChange={setJoinPolicy}
        />
      </SearchFilterBar>

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-gray-600" aria-live="polite">
          {total !== undefined &&
            `${total} club${total === 1 ? '' : 's'} and labs`}
        </p>
        <Select value={sort} onValueChange={(v) => setSort(v as typeof sort)}>
          <SelectTrigger className="w-40 bg-card shadow-none" aria-label="Sort">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="score">Ranked score</SelectItem>
            <SelectItem value="members">Most members</SelectItem>
            <SelectItem value="newest">Newest</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {error ? (
        <ErrorPanel error={error} />
      ) : isLoading && !clubs ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-64 rounded-lg" />
          ))}
        </div>
      ) : clubs?.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {clubs.map((c, i) => (
            <ClubCard
              key={c.id}
              club={c}
              rank={sort === 'score' ? i + 1 : undefined}
            />
          ))}
        </div>
      ) : (
        <StatePanel kind="no-results" title="No clubs match your search">
          Try other words, or clear the filters.
        </StatePanel>
      )}
    </div>
  );
}
