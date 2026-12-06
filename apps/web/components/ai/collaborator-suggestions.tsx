'use client';

import Link from 'next/link';
import { useCollaborators } from '@/hooks/use-ai-tools';
import { Skeleton } from '@/components/ui/skeleton';
import { AiMark } from '@/components/provenance';
import { ResearcherAvatar } from '@/components/researcher-avatar';

/** People worth meeting, each with the reason the match was made. */
export function CollaboratorSuggestions() {
  const { suggestions, isLoading } = useCollaborators();
  if (isLoading) return <Skeleton className="h-40 rounded-2xl" />;
  if (!suggestions?.length) return null;
  return (
    <section aria-labelledby="collab" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="collab" className="text-lg">
          Suggested collaborators
        </h2>
        <AiMark>Matched by AI</AiMark>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {suggestions.map((s) => (
          <Link
            key={s.researcher.id}
            href={`/community/${s.researcher.id}`}
            className="card-lift flex flex-col gap-3 rounded-2xl border border-border bg-card p-4"
          >
            <div className="flex items-center gap-3">
              <ResearcherAvatar name={s.researcher.name} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">
                  {s.researcher.name}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {s.researcher.headline}
                </p>
              </div>
            </div>
            <p className="text-sm leading-relaxed text-gray-700">{s.reason}</p>
            <div className="mt-auto flex flex-wrap gap-1.5">
              {s.sharedTopics.map((t) => (
                <span
                  key={t}
                  className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium"
                >
                  {t}
                </span>
              ))}
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
