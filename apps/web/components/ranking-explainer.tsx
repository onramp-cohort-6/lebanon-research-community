import { Info } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';

/** Explains why one five-star vote does not beat 25 strong reviews. */
export function RankingExplainer({
  platformAverage,
}: {
  platformAverage?: number;
}) {
  return (
    <Popover>
      <PopoverTrigger className="inline-flex items-center gap-1 text-sm font-medium text-cedar-700 hover:underline">
        <Info className="h-3.5 w-3.5" /> How ranking works
      </PopoverTrigger>
      <PopoverContent className="w-80 space-y-3 text-sm" align="end">
        <p className="font-medium text-ink">Ranked score</p>
        <p className="text-gray-600">
          Clubs with few ratings are pulled toward the platform average, so a
          single five-star vote cannot outrank an active club with many strong
          reviews.
        </p>
        <p className="rounded bg-gray-100 px-3 py-2 font-mono text-xs text-gray-800">
          score = v/(v+m)·R + m/(v+m)·C
        </p>
        <p className="text-xs leading-relaxed text-gray-600">
          v = number of ratings, R = the club’s average, C = platform average
          {platformAverage !== undefined
            ? ` (${platformAverage.toFixed(2)})`
            : ''}
          , m = 10. Example: 25 ratings at 4.8 score 4.60; one rating of 5.0
          scores 4.18.
        </p>
      </PopoverContent>
    </Popover>
  );
}
