import { cn } from '@/lib/utils';

export function initials(name: string) {
  const parts = name.split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '?';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}

/** Neutral initials avatar. */
export function ResearcherAvatar({
  name,
  size = 'md',
  className,
}: {
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-medium',
        size === 'sm' && 'h-8 w-8 text-xs',
        size === 'md' && 'h-11 w-11 text-sm',
        size === 'lg' && 'h-20 w-20 font-display text-2xl',
        'bg-muted text-foreground',
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
