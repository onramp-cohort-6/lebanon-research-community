'use client';

import Link from 'next/link';
import { use, useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ExternalLink,
  Lock,
  NotebookPen,
  RotateCw,
} from 'lucide-react';
import type { Citation } from '@repo/contracts';
import { useWorkspaceBySlug } from '@/hooks/use-workspaces';
import {
  usePaperText,
  useRecordRead,
  useReindexPaper,
} from '@/hooks/use-papers';
import { fileUrl } from '@/lib/upload';
import { authorLine } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { DraftMark } from '@/components/provenance';
import { IndexStatus } from '@/components/index-status';
import { PaperRating } from '@/components/paper-rating';
import { AiPanel } from '@/components/ai-panel';
import { PaperNotes } from '@/components/paper-notes';
import { ReadingListButton } from '@/components/paper-actions';
import { ErrorPanel, StatePanel } from '@/components/state-panel';

const HIGHLIGHT_MS = 2400;
// The one paragraph of a paper indexed from its abstract only. The reader
// shows it as the abstract card, not as a section.
const ABSTRACT_PARAGRAPH_ID = 's0p0';

type View = 'paper' | 'ai' | 'notes';
const viewLabel: Record<View, string> = {
  paper: 'Paper',
  ai: 'AI reading help',
  notes: 'Notes',
};

function ViewTabs({
  views,
  current,
  onSelect,
  label,
  className,
}: {
  views: View[];
  current: View;
  onSelect: (view: View) => void;
  label: string;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        'grid auto-cols-fr grid-flow-col rounded-md border border-input bg-card p-0.5',
        className,
      )}
    >
      {views.map((v) => (
        <button
          key={v}
          role="tab"
          aria-selected={current === v}
          onClick={() => onSelect(v)}
          className={cn(
            'rounded py-2 text-sm font-medium',
            current === v ? 'bg-cedar-700 text-white' : 'text-gray-600',
          )}
        >
          {viewLabel[v]}
        </button>
      ))}
    </div>
  );
}

/** Beside a passage: starts a note about it. Shows on hover, focus and touch. */
function NoteOnPassage({
  passage,
  onClick,
}: {
  passage: string | null;
  onClick: () => void;
}) {
  const label = `Write a note on this passage${passage ? ` (${passage})` : ''}`;
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="absolute -top-3 right-0 rounded-full border border-border bg-card p-1.5 text-cedar-700 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-70"
    >
      <NotebookPen className="h-3.5 w-3.5" />
    </button>
  );
}

export default function PaperReaderPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; paperId: string }>;
  searchParams: Promise<{ p?: string }>;
}) {
  const { slug, paperId } = use(params);
  // A library search result opens the paper at its passage (?p=s2p3)
  const { p: openAt } = use(searchParams);
  const {
    workspace,
    error: workspaceError,
    notFound,
  } = useWorkspaceBySlug(slug);
  const { reader, error, isLoading } = usePaperText(workspace?.id, paperId);
  const reindex = useReindexPaper(workspace?.id, paperId);
  useRecordRead(workspace?.id, reader?.paper.id);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<View>('paper');
  const [side, setSide] = useState<'ai' | 'notes'>('ai'); // the right column
  const [noteAnchor, setNoteAnchor] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  // Scrolls a passage into view and highlights it: a clicked citation, or the
  // passage a search result points at
  const showPassage = useCallback((paragraphId: string) => {
    setMobileView('paper');
    requestAnimationFrame(() => {
      document
        .getElementById(`para-${paragraphId}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    setHighlighted(paragraphId);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setHighlighted(null), HIGHLIGHT_MS);
  }, []);
  const showCitation = useCallback(
    (c: Citation) => showPassage(c.paragraphId),
    [showPassage],
  );

  const selectView = (view: View) => {
    setMobileView(view);
    if (view !== 'paper') setSide(view);
  };
  const noteOn = (paragraphId: string) => {
    selectView('notes');
    setNoteAnchor(paragraphId);
  };
  // Only when there is no full text: there the same id is the first paragraph
  const abstractOnly = reader?.paper.index.source === 'ABSTRACT';
  // Where a note's passage is; null once re-indexing has moved it away
  const passageLabel = (paragraphId: string) => {
    if (abstractOnly && paragraphId === ABSTRACT_PARAGRAPH_ID) {
      return 'Abstract';
    }
    const section = reader?.sections.find((s) =>
      s.paragraphs.some((p) => p.id === paragraphId),
    );
    if (!section) return null;
    return section.number
      ? `§${section.number}`
      : section.heading || 'Front matter';
  };

  const loaded = !!reader && !!workspace;
  useEffect(() => {
    if (loaded && openAt) showPassage(openAt);
  }, [loaded, openAt, showPassage]);

  if (notFound) {
    return (
      <StatePanel
        kind="error"
        title="Not found in this workspace"
        action={
          <Button asChild size="sm">
            <Link href="/clubs">Browse clubs</Link>
          </Button>
        }
      >
        This paper belongs to a workspace you are not a member of, or it does
        not exist. Join the club to read its papers.
      </StatePanel>
    );
  }
  // The API answers the same for a paper of another workspace and for one
  // that does not exist
  if (workspace && !reader && error?.status === 404) {
    return (
      <StatePanel
        kind="error"
        title="Not found in this workspace"
        action={
          <Button asChild size="sm">
            <Link href={`/w/${slug}`}>Open the library</Link>
          </Button>
        }
      >
        {workspace.name} has no such paper. It may have been removed, or the
        link may be for another club.
      </StatePanel>
    );
  }
  // A failed refresh keeps the page, and a note being written
  const loadError = error ?? workspaceError;
  if (loadError && !reader) return <ErrorPanel error={loadError} />;
  if (isLoading || !reader || !workspace) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-5 w-1/2" />
        <Skeleton className="h-96 rounded-lg" />
      </div>
    );
  }

  const { paper } = reader;
  const sourceUrl = paper.arxivId
    ? `https://arxiv.org/abs/${paper.arxivId}`
    : paper.doi
      ? `https://doi.org/${paper.doi}`
      : null;

  return (
    <div className="space-y-4">
      <Link
        href={`/w/${slug}`}
        className="inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" /> {workspace.name}
      </Link>

      <header className="space-y-3 border-b border-border pb-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="eyebrow flex items-center gap-1">
            <Lock className="h-3 w-3" /> {workspace.name}
          </span>
          {paper.isDraft && <DraftMark />}
          <IndexStatus index={paper.index} />
          {reader.paperId && (
            <div className="ml-auto">
              <ReadingListButton
                key={reader.paperId}
                paper={{
                  id: reader.paperId,
                  viewerCollectionIds: reader.viewerCollectionIds,
                }}
              />
            </div>
          )}
        </div>
        <h1 className="max-w-4xl text-2xl md:text-[28px]">{paper.title}</h1>
        <PaperRating workspaceId={workspace.id} paperId={paper.id} />
        <p className="text-sm text-gray-700">
          {authorLine(paper.authors, 4)}
          {paper.venue && (
            <span className="text-gray-500">
              {' '}
              · {paper.venue}
              {paper.year ? ` ${paper.year}` : ''}
            </span>
          )}
          {sourceUrl && (
            <a
              href={sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="ml-2 inline-flex items-center gap-1 font-mono text-xs text-cedar-700 hover:underline"
            >
              {paper.arxivId ? `arXiv:${paper.arxivId}` : paper.doi}{' '}
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </p>
        {paper.index.status === 'FAILED' && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-md border border-error/20 bg-error-light p-3 text-sm sm:flex-row sm:items-center"
          >
            <p className="flex-1 text-error-dark">
              <strong>Indexing failed.</strong> {paper.index.failureReason}{' '}
              Upload a PDF with selectable text, or retry.
            </p>
            <Button
              size="sm"
              variant="outline"
              className="bg-card"
              onClick={reindex}
            >
              <RotateCw className="h-3.5 w-3.5" /> Retry indexing
            </Button>
          </div>
        )}
      </header>

      {/* Mobile: one column at a time */}
      <ViewTabs
        views={['paper', 'ai', 'notes']}
        current={mobileView}
        onSelect={selectView}
        label="Reader view"
        className="lg:hidden"
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_400px] xl:gap-12">
        <article
          className={cn('min-w-0', mobileView !== 'paper' && 'hidden lg:block')}
        >
          {reader.abstract && (
            <section
              id={abstractOnly ? `para-${ABSTRACT_PARAGRAPH_ID}` : undefined}
              className={cn(
                'group relative mb-5 scroll-mt-24 rounded-3xl bg-card p-4 ring-1 ring-border transition-colors duration-500 md:p-5',
                abstractOnly &&
                  highlighted === ABSTRACT_PARAGRAPH_ID &&
                  'bg-cedar-50 ring-cedar-700',
              )}
            >
              {abstractOnly && (
                <NoteOnPassage
                  passage="Abstract"
                  onClick={() => noteOn(ABSTRACT_PARAGRAPH_ID)}
                />
              )}
              <p className="eyebrow mb-2">Abstract</p>
              <p className="font-display text-[17px] leading-[1.7] text-gray-800">
                {reader.abstract}
              </p>
            </section>
          )}
          {reader.sections.length === 0 && (
            <p className="mb-5 text-sm text-gray-600">
              The full text appears here once the paper is indexed.
              {reader.paper.pdfUrl && (
                <>
                  {' '}
                  <a
                    href={fileUrl(reader.paper.pdfUrl)}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-cedar-700 underline"
                  >
                    Open the PDF
                  </a>
                </>
              )}
            </p>
          )}
          <div className="space-y-5">
            {/* Keyed by position: the front matter, Abstract and named
                headings all have no number (review of #50) */}
            {reader.sections.map((s, i) => (
              <section
                key={i}
                aria-labelledby={s.heading ? `sec-${i}` : undefined}
              >
                {s.heading && (
                  <h2
                    id={`sec-${i}`}
                    className="mb-3 flex items-baseline gap-3 text-xl"
                  >
                    {s.number && (
                      <span className="font-mono text-sm font-medium text-gray-500">
                        §{s.number}
                      </span>
                    )}
                    {s.heading}
                  </h2>
                )}
                <div className="space-y-4">
                  {s.paragraphs.map((p) => (
                    <p
                      key={p.id}
                      id={`para-${p.id}`}
                      className={cn(
                        'group relative -mx-3 scroll-mt-24 rounded-md border-l-2 border-transparent px-3 py-1 font-display text-[17px] leading-[1.75] text-gray-800 transition-colors duration-500',
                        highlighted === p.id && 'border-cedar-700 bg-cedar-50',
                      )}
                    >
                      {p.text}
                      <NoteOnPassage
                        passage={passageLabel(p.id)}
                        onClick={() => noteOn(p.id)}
                      />
                    </p>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </article>

        <div
          className={cn(
            'lg:sticky lg:top-20 lg:self-start',
            mobileView === 'paper' && 'hidden lg:block',
          )}
        >
          <ViewTabs
            views={['ai', 'notes']}
            current={side}
            onSelect={selectView}
            label="Beside the paper"
            className="mb-3 hidden lg:grid"
          />
          {/* Both stay mounted: an answer being written and a draft note
              survive a look at the other tab */}
          <div className={cn(side !== 'ai' && 'hidden')}>
            <AiPanel
              workspaceId={workspace.id}
              paper={paper}
              onCite={showCitation}
            />
          </div>
          <div className={cn(side !== 'notes' && 'hidden')}>
            <PaperNotes
              workspaceId={workspace.id}
              paperId={paper.id}
              group={workspace.kind === 'LAB' ? 'lab' : 'club'}
              role={workspace.role}
              anchor={noteAnchor}
              onAnchorClear={() => setNoteAnchor(null)}
              passageLabel={passageLabel}
              onPassage={showPassage}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
