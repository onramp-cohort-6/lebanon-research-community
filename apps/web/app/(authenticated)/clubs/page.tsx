'use client';

import { useDeferredValue, useState } from 'react';
import { Search } from 'lucide-react';
import type { ClubListRequest, JoinPolicy } from '@repo/contracts';
import { useClubs } from '@/hooks/use-clubs';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import { ErrorPanel, StatePanel } from '@/components/state-panel';
import { joinPolicyLabel } from '@/lib/format';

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

      <div className="flex flex-col gap-3 rounded-3xl border border-border bg-card p-3 md:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-gray-500" />
          <Label htmlFor="club-q" className="sr-only">
            Search clubs
          </Label>
          <Input
            id="club-q"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by name or topic"
            className="pl-9 shadow-none"
          />
        </div>
        <div className="grid grid-cols-2 gap-3 md:flex">
          <FieldSelect
            value={subtopic}
            onChange={setSubtopic}
            className="col-span-2 md:w-52"
          />
          <Select
            value={joinPolicy ?? 'all'}
            onValueChange={(v) =>
              setJoinPolicy(v === 'all' ? undefined : (v as JoinPolicy))
            }
          >
            <SelectTrigger
              className="w-full shadow-none md:w-48"
              aria-label="Join policy"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any join policy</SelectItem>
              {(Object.keys(joinPolicyLabel) as JoinPolicy[]).map((p) => (
                <SelectItem key={p} value={p}>
                  {joinPolicyLabel[p]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={sort} onValueChange={(v) => setSort(v as typeof sort)}>
            <SelectTrigger
              className="w-full shadow-none md:w-44"
              aria-label="Sort"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="score">Ranked score</SelectItem>
              <SelectItem value="members">Most members</SelectItem>
              <SelectItem value="newest">Newest</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <p className="text-sm text-gray-600" aria-live="polite">
        {total !== undefined &&
          `${total} club${total === 1 ? '' : 's'} and labs`}
      </p>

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
          Try another field, or clear the join-policy filter.
        </StatePanel>
      )}
    </div>
  );
}
