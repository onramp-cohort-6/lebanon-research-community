'use client';

import Link from 'next/link';
import { Suspense, useDeferredValue, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { BadgeCheck, MapPin, Search } from 'lucide-react';
import type { ResearcherListRequest } from '@repo/contracts';
import { useResearchers } from '@/hooks/use-researchers';
import { useInstitutions } from '@/hooks/use-institutions';
import { ShowMore } from '@/components/connection-person-row';
import { InstitutionLeaderboard } from '@/components/institution-leaderboard';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { CollaboratorSuggestions } from '@/components/ai/collaborator-suggestions';
import { FieldSelect } from '@/components/field-select';
import { PageHeader } from '@/components/page-header';
import { ResearcherAvatar } from '@/components/researcher-avatar';
import { ErrorPanel, StatePanel } from '@/components/state-panel';
import { Mark } from '@/components/provenance';
import { cn } from '@/lib/utils';

const LOCATIONS = [
  { value: undefined, label: 'Everywhere' },
  { value: 'LEBANON', label: 'In Lebanon' },
  { value: 'ABROAD', label: 'Abroad' },
] as const;

function Directory() {
  const params = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [city, setCity] = useState('');
  const [organizationId, setOrganizationId] = useState<string | undefined>();
  const [location, setLocation] = useState<ResearcherListRequest['location']>();
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [subtopic, setSubtopic] = useState<string | undefined>();
  const deferredQ = useDeferredValue(q);
  const deferredCity = useDeferredValue(city);
  const { institutions } = useInstitutions();

  const {
    researchers,
    total,
    hasMore,
    loadingMore,
    showMore,
    error,
    isLoading,
  } = useResearchers({
    q: deferredQ.trim(),
    city: deferredCity.trim(),
    organizationId,
    location,
    verifiedOnly: verifiedOnly ? 'true' : undefined,
    subtopic,
  });
  const hasFilters = !!(
    q.trim() ||
    city.trim() ||
    organizationId ||
    location ||
    verifiedOnly ||
    subtopic
  );

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Community directory"
        title="Researchers and institutions"
        description="Students, faculty and independent researchers across Lebanon and the diaspora. Verified marks come from the named institution, not the researcher."
      />

      <CollaboratorSuggestions />

      <InstitutionLeaderboard
        selectedId={organizationId}
        onSelect={setOrganizationId}
      />

      <div className="flex flex-col gap-3 rounded-3xl border border-border bg-card p-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-gray-500" />
          <Label htmlFor="dir-q" className="sr-only">
            Search by name or institution
          </Label>
          <Input
            id="dir-q"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Name or institution"
            className="pl-9 shadow-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Select
            value={organizationId ?? 'all'}
            onValueChange={(v) =>
              setOrganizationId(v === 'all' ? undefined : v)
            }
          >
            <SelectTrigger
              className="w-full shadow-none sm:w-56"
              aria-label="Institution"
            >
              <SelectValue placeholder="All institutions" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All institutions</SelectItem>
              {institutions?.map((i) => (
                <SelectItem key={i.id} value={i.id}>
                  {i.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldSelect
            value={subtopic}
            onChange={setSubtopic}
            className="sm:w-56"
          />
          <div className="relative w-full sm:w-40">
            <MapPin className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-gray-500" />
            <Label htmlFor="dir-city" className="sr-only">
              City
            </Label>
            <Input
              id="dir-city"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City"
              className="pl-9 shadow-none"
            />
          </div>
          <div
            role="radiogroup"
            aria-label="Location"
            className="flex rounded-md border border-input p-0.5"
          >
            {LOCATIONS.map((l) => (
              <button
                key={l.label}
                type="button"
                role="radio"
                aria-checked={location === l.value}
                onClick={() => setLocation(l.value)}
                className={cn(
                  'rounded px-3 py-1.5 text-sm transition-colors',
                  location === l.value
                    ? 'bg-cedar-700 text-white'
                    : 'text-gray-600 hover:bg-gray-100',
                )}
              >
                {l.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="verified"
              checked={verifiedOnly}
              onCheckedChange={(v) => setVerifiedOnly(v === true)}
            />
            <Label htmlFor="verified" className="text-sm font-normal">
              Verified achievements only
            </Label>
          </div>
        </div>
      </div>

      <p className="text-sm text-gray-600" aria-live="polite">
        {total !== undefined && `${total} researcher${total === 1 ? '' : 's'}`}
      </p>

      {error ? (
        <ErrorPanel error={error} />
      ) : isLoading && !researchers ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-44 rounded-lg" />
          ))}
        </div>
      ) : researchers?.length ? (
        <div className="space-y-4">
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {researchers.map((r) => (
              <li
                key={r.id}
                className="group card-lift relative flex flex-col rounded-3xl border border-border bg-card p-4"
              >
                <div className="flex items-start gap-3">
                  <span>
                    <ResearcherAvatar
                      name={r.name}
                      className="ring-2 ring-card"
                    />
                  </span>
                  <div className="min-w-0">
                    <Link
                      href={`/community/${r.id}`}
                      className="font-display text-[17px] font-semibold text-ink after:absolute after:inset-0 group-hover:text-cedar-800"
                    >
                      {r.name}
                    </Link>
                    <p className="text-sm leading-snug text-gray-600">
                      {r.headline}
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-gray-600">
                  <span className="flex items-center gap-1">
                    {r.city}
                    {r.isAbroad && ' · abroad'}
                  </span>
                  {r.primaryAffiliation && (
                    <span className="font-medium text-gray-700">
                      · {r.primaryAffiliation.shortName}
                    </span>
                  )}
                </div>
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                  {r.verifiedAchievementCount > 0 ? (
                    <Mark tone="verified" icon={BadgeCheck}>
                      {r.verifiedAchievementCount} verified
                    </Mark>
                  ) : (
                    <Mark tone="neutral">No verified entries</Mark>
                  )}
                  <span className="text-xs text-gray-500">{r.fields[0]}</span>
                </div>
              </li>
            ))}
          </ul>
          <ShowMore
            shown={researchers.length}
            total={total}
            hasMore={hasMore}
            loading={loadingMore}
            onClick={showMore}
          />
        </div>
      ) : (
        <StatePanel
          kind="no-results"
          title="No researchers match these filters"
        >
          {hasFilters
            ? 'Try fewer filters, or include researchers abroad.'
            : 'The directory is empty.'}
        </StatePanel>
      )}
    </div>
  );
}

export default function CommunityPage() {
  return (
    <Suspense>
      <Directory />
    </Suspense>
  );
}
