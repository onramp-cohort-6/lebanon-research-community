import { cn } from '@/lib/utils';

/** Cedar mark: three tiers on a gradient tile (CSS gradient, so repeated marks never share an SVG id). */
export function CedarMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-cedar-700',
        className,
      )}
    >
      <svg viewBox="0 0 32 32" className="h-full w-full">
        <path d="M16 6 L20.5 11.5 H11.5 Z" fill="#fff" />
        <path d="M16 10 L23 16.5 H9 Z" fill="#fff" />
        <path d="M16 14 L26 22 H6 Z" fill="#fff" />
        <rect x="14.8" y="22" width="2.4" height="4.5" rx="0.6" fill="#fff" />
      </svg>
    </span>
  );
}

export function Wordmark({
  className,
  inverted = false,
}: {
  className?: string;
  inverted?: boolean;
}) {
  return (
    <span className={cn('flex items-center gap-2', className)}>
      <CedarMark />
      <span
        className={cn(
          'font-display text-lg font-bold tracking-tight',
          inverted ? 'text-white' : 'text-foreground',
        )}
      >
        CedarScholar
      </span>
    </span>
  );
}
