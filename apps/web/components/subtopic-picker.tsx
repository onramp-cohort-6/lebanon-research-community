'use client';

import { useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import { useTopics } from '@/hooks/use-feed';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/** Chooses up to `max` subtopics (by slug) from the fixed list (task-25). */
export function SubtopicPicker({
  id,
  label,
  value,
  onChange,
  max,
}: {
  id: string;
  label: string;
  value: string[];
  onChange: (slugs: string[]) => void;
  max: number;
}) {
  const { topics, error } = useTopics();
  const [search, setSearch] = useState('');
  const words = search.trim().toLowerCase();
  const full = value.length >= max;
  const nameOf = new Map(
    topics?.flatMap((t) => t.subtopics.map((s) => [s.slug, s.name])),
  );
  // A topic's name matches all of its subtopics
  const groups = topics
    ?.map((t) => ({
      ...t,
      subtopics: t.name.toLowerCase().includes(words)
        ? t.subtopics
        : t.subtopics.filter((s) => s.name.toLowerCase().includes(words)),
    }))
    .filter((t) => t.subtopics.length > 0);

  const toggle = (slug: string) =>
    onChange(
      value.includes(slug) ? value.filter((s) => s !== slug) : [...value, slug],
    );

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <Label htmlFor={id}>{label}</Label>
        <span className="text-xs text-muted-foreground" aria-live="polite">
          {value.length} of {max}
        </span>
      </div>
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {value.map((slug) => (
            <li key={slug}>
              <button
                type="button"
                onClick={() => toggle(slug)}
                aria-label={`Remove ${nameOf.get(slug) ?? slug}`}
                className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium"
              >
                {nameOf.get(slug) ?? slug}
                <X className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          id={id}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          // Enter must not submit the form around the picker
          onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
          placeholder="Search fields"
          className="bg-card pl-9"
        />
      </div>
      <div className="max-h-52 space-y-3 overflow-y-auto rounded-xl border border-border bg-card p-3">
        {error ? (
          <p className="text-sm text-error">The list could not be loaded.</p>
        ) : !groups ? (
          <Skeleton className="h-24 rounded-lg" />
        ) : groups.length === 0 ? (
          <p className="text-sm text-muted-foreground">No field matches.</p>
        ) : (
          groups.map((t) => (
            <fieldset key={t.slug}>
              <legend className="mb-1.5 text-xs font-semibold text-muted-foreground">
                {t.name}
              </legend>
              <div className="flex flex-wrap gap-1.5">
                {t.subtopics.map((s) => {
                  const chosen = value.includes(s.slug);
                  return (
                    <button
                      key={s.slug}
                      type="button"
                      aria-pressed={chosen}
                      disabled={full && !chosen}
                      onClick={() => toggle(s.slug)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors disabled:opacity-40',
                        chosen
                          ? 'border-cedar-700 bg-cedar-700 text-white'
                          : 'border-border hover:border-gray-400',
                      )}
                    >
                      {chosen && <Check className="h-3 w-3" />}
                      {s.name}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))
        )}
      </div>
    </div>
  );
}
