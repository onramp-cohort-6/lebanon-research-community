'use client';

import { useKeyTerms } from '@/hooks/use-ai-tools';
import { Skeleton } from '@/components/ui/skeleton';
import { AiMark } from '@/components/provenance';

/** Glossary of the terms a newcomer needs, each pointing at its section. */
export function KeyTerms({ paperId }: { paperId: string }) {
  const { terms, isLoading } = useKeyTerms(paperId);
  if (isLoading) return <Skeleton className="h-40 rounded-2xl" />;
  if (!terms?.length) return null;
  return (
    <section
      aria-labelledby="key-terms"
      className="rounded-2xl border border-border bg-card p-4"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 id="key-terms" className="text-base">
          Key terms
        </h2>
        <AiMark>AI</AiMark>
      </div>
      <dl className="divide-y divide-border">
        {terms.map((t) => (
          <div key={t.term} className="py-2.5">
            <dt className="flex items-baseline justify-between gap-2 text-sm font-semibold">
              {t.term}
              <span className="font-mono text-[11px] font-normal text-muted-foreground">
                §{t.sectionNumber}
              </span>
            </dt>
            <dd className="text-sm leading-relaxed text-muted-foreground">
              {t.definition}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
