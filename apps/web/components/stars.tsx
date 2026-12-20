'use client';

import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';

export function StarDisplay({
  value,
  className,
}: {
  value: number | null;
  className?: string;
}) {
  const rounded = Math.round(value ?? 0);
  return (
    <span
      className={cn('inline-flex items-center gap-0.5', className)}
      aria-label={
        value === null ? 'No ratings yet' : `${value.toFixed(1)} out of 5`
      }
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={cn(
            'h-3.5 w-3.5',
            n <= rounded
              ? 'fill-foreground text-foreground'
              : 'fill-gray-200 text-gray-200',
          )}
        />
      ))}
    </span>
  );
}

export function StarInput({
  value,
  onChange,
  label,
  size = 'md',
}: {
  value: number;
  onChange: (v: number) => void;
  label: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n > 1 ? 's' : ''}`}
          onClick={() => onChange(n)}
          className="rounded p-0.5 transition-transform hover:scale-110"
        >
          <Star
            className={cn(
              size === 'sm' ? 'h-5 w-5' : 'h-7 w-7',
              n <= value
                ? 'fill-foreground text-foreground'
                : 'fill-transparent text-gray-400',
            )}
          />
        </button>
      ))}
    </div>
  );
}
