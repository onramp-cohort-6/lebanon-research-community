'use client';

import { StarInput } from '@/components/stars';
import { usePaperRating } from '@/hooks/use-paper-rating';

/** "Rate this paper": the member's stars, and the club's average (task-34). */
export function PaperRating({
  workspaceId,
  paperId,
}: {
  workspaceId: string;
  paperId: string;
}) {
  const { rating, error, rate } = usePaperRating(workspaceId, paperId);

  if (!rating) {
    return error ? (
      <p className="text-sm text-gray-500">Ratings could not be loaded.</p>
    ) : null;
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="text-sm text-gray-600">Rate this paper</span>
      <StarInput
        size="sm"
        label="Rate this paper"
        value={rating.mine ?? 0}
        // Clicking your current star again removes your rating
        onChange={(n) => rate(n === rating.mine ? null : n)}
      />
      <span className="text-sm text-gray-500">
        {rating.average === null
          ? 'No ratings yet'
          : `${rating.average.toFixed(1)} · ${rating.count} rating${rating.count === 1 ? '' : 's'}`}
      </span>
    </div>
  );
}
