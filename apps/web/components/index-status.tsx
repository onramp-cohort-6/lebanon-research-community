import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import type { PaperIndex } from '@repo/contracts';
import { Progress } from '@/components/ui/progress';

/** AI index progress: Indexed, Indexing 38 / 112, or Indexing failed. */
export function IndexStatus({
  index,
  compact = false,
}: {
  index: PaperIndex;
  compact?: boolean;
}) {
  if (index.status === 'INDEXED') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-cedar-700">
        <CheckCircle2 className="h-3.5 w-3.5" />
        {index.source === 'ABSTRACT' ? (
          <span title="This paper has no PDF here, so only its title and abstract were indexed. The AI answers from those alone.">
            Indexed (abstract only)
          </span>
        ) : (
          'Indexed'
        )}
      </span>
    );
  }
  if (index.status === 'FAILED') {
    return (
      <span
        className="inline-flex items-center gap-1.5 text-xs font-medium text-error"
        title={index.failureReason ?? undefined}
      >
        <AlertCircle className="h-3.5 w-3.5" /> Indexing failed
      </span>
    );
  }
  const total = index.totalChunks;
  const pct = total ? Math.round((index.indexedChunks / total) * 100) : 0;
  return (
    <span className="inline-flex min-w-0 items-center gap-2 text-xs font-medium text-cedar-800">
      <Loader2 className="h-3.5 w-3.5 animate-spin" />
      {index.status === 'QUEUED'
        ? 'Queued for indexing'
        : `Indexing ${index.indexedChunks} / ${total ?? '?'}`}
      {!compact && total ? <Progress value={pct} className="h-1 w-20" /> : null}
    </span>
  );
}
