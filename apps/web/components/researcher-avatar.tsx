import { cn } from '@/lib/utils';

export function initials(name: string) {
  const parts = name.split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '?';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}

const SIZES = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-16 w-16 font-display text-xl',
};

/** Profile photo when there is one, otherwise neutral initials. */
export function ResearcherAvatar({
  name,
  src,
  size = 'md',
  className,
}: {
  name: string;
  src?: string; // full URL, see fileUrl()
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  if (src)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- signed redirect URLs cannot go through next/image
      <img
        src={src}
        alt=""
        className={cn(
          'shrink-0 rounded-full bg-muted object-cover',
          SIZES[size],
          className,
        )}
      />
    );
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-medium',
        SIZES[size],
        'bg-muted text-foreground',
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
