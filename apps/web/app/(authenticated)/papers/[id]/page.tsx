'use client';

import Link from 'next/link';
import { use } from 'react';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { usePaperDetail } from '@/hooks/use-paper-detail';
import { usePosts } from '@/hooks/use-posts';
import { compactNumber, plural, timeAgo } from '@/lib/format';
import { Skeleton } from '@/components/ui/skeleton';
import { PaperCover, TopicChip } from '@/components/paper-cover';
import { ReadingListButton, ShareButton } from '@/components/paper-actions';
import { PaperTile } from '@/components/paper-card';
import { PostCard } from '@/components/post-card';
import { PublicPaperAi } from '@/components/public-paper-ai';
import { KeyTerms } from '@/components/ai/key-terms';
import { ResearcherAvatar } from '@/components/researcher-avatar';
import { ErrorPanel } from '@/components/state-panel';

export default function PaperPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { paper, error, isLoading } = usePaperDetail(id);
  const { posts } = usePosts({ paperId: id });

  if (error) return <ErrorPanel error={error} />;
  if (isLoading || !paper) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-40 rounded-2xl md:h-56" />
        <Skeleton className="h-12 w-3/4" />
        <Skeleton className="h-40 rounded-2xl" />
      </div>
    );
  }

  const source = paper.arxivId
    ? {
        label: `arXiv:${paper.arxivId}`,
        url: `https://arxiv.org/abs/${paper.arxivId}`,
      }
    : paper.doi
      ? { label: paper.doi, url: `https://doi.org/${paper.doi}` }
      : null;

  return (
    <div className="space-y-5">
      <Link
        href="/papers"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Papers
      </Link>

      <div className="relative h-40 overflow-hidden rounded-2xl md:h-56">
        <PaperCover seed={paper.id} />
        <div className="absolute inset-x-0 bottom-0 flex flex-wrap gap-2 p-4 md:p-5">
          <span className="rounded-full bg-black/40 px-3 py-1 text-xs font-medium text-white backdrop-blur">
            {paper.venue ?? 'Preprint'}
            {paper.year ? ` · ${paper.year}` : ''}
          </span>
          {paper.citationCount !== null && (
            <span className="rounded-full bg-black/40 px-3 py-1 text-xs font-medium text-white backdrop-blur">
              {compactNumber(paper.citationCount)} citations
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <article className="min-w-0 space-y-5">
          <header className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <TopicChip topic={paper.topic} />
              {paper.subtopics.map((s) => (
                <span
                  key={s}
                  className="rounded-full border border-border px-2 py-0.5"
                >
                  {s}
                </span>
              ))}
              <span>· {timeAgo(paper.publishedAt)}</span>
            </div>
            <h1 className="text-2xl leading-[1.1] md:text-3xl">
              {paper.title}
            </h1>
            <ul className="flex flex-wrap gap-2">
              {paper.authors.map((a, i) => {
                const chip = (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-muted py-1 pr-3 pl-1 text-sm font-medium">
                    <ResearcherAvatar
                      name={a.name}
                      size="sm"
                      className="h-6 w-6 text-[10px]"
                    />
                    {a.name}
                  </span>
                );
                return (
                  <li key={`${a.name}-${i}`}>
                    {a.id ? (
                      <Link
                        href={`/community/${a.id}`}
                        className="hover:opacity-80"
                      >
                        {chip}
                      </Link>
                    ) : (
                      chip
                    )}
                  </li>
                );
              })}
            </ul>
            <p className="text-sm text-muted-foreground">
              {paper.institutions.join(' · ')}
            </p>
            <div className="flex flex-wrap items-center gap-2 border-y border-border py-3">
              <ReadingListButton paper={paper} size="lg" />
              <ShareButton
                path={`/papers/${paper.id}`}
                title={paper.title}
                size="lg"
              />
            </div>
          </header>

          <section className="border-l-2 border-cedar-500 pl-5">
            <p className="eyebrow mb-2">In one sentence</p>
            <p className="font-display text-xl leading-snug font-semibold md:text-2xl">
              {paper.takeaway}
            </p>
          </section>

          <PublicPaperAi paper={paper} />
          <KeyTerms paperId={paper.id} />

          <section aria-label="Abstract">
            <details className="group rounded-2xl border border-border bg-card p-4">
              <summary className="cursor-pointer list-none font-semibold marker:hidden">
                Abstract{' '}
                <span className="text-sm font-normal text-muted-foreground group-open:hidden">
                  · tap to read
                </span>
              </summary>
              <p className="mt-3 text-[15px] leading-relaxed text-gray-700">
                {paper.abstract}
              </p>
            </details>
          </section>

          <section aria-labelledby="discussed" className="space-y-4">
            <h2 id="discussed">
              Discussed in {plural(posts?.length ?? paper.postCount, 'post')}
            </h2>
            {posts?.length ? (
              <div className="space-y-4">
                {posts.map((p) => (
                  <PostCard key={p.id} post={p} hideAttachment />
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No one has posted about this paper yet. Share it from the feed.
              </p>
            )}
          </section>

          {paper.similar.length > 0 && (
            <section aria-labelledby="similar" className="space-y-4">
              <h2 id="similar">You might also like</h2>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {paper.similar.map((p) => (
                  <PaperTile key={p.id} paper={p} />
                ))}
              </div>
            </section>
          )}
        </article>

        <aside className="no-scrollbar space-y-4 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto">
          <section className="space-y-3 rounded-2xl border border-border bg-card p-4 text-sm">
            <h2 className="text-base">Paper info</h2>
            <dl className="space-y-2">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Venue</dt>
                <dd className="text-right font-medium">
                  {paper.venue ?? 'Preprint'}
                </dd>
              </div>
              {paper.year && (
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Year</dt>
                  <dd className="font-medium">{paper.year}</dd>
                </div>
              )}
              {paper.citationCount !== null && (
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Citations</dt>
                  <dd className="font-medium">
                    {compactNumber(paper.citationCount)}
                  </dd>
                </div>
              )}
            </dl>
            {source && (
              <a
                href={source.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between rounded-2xl bg-muted px-4 py-2.5 font-mono text-xs font-medium hover:bg-gray-200"
              >
                {source.label} <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
