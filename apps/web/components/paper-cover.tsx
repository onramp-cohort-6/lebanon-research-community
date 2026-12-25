'use client';

import { useId } from 'react';
import { useTopicName } from '@/hooks/use-feed';
import { cn } from '@/lib/utils';

/** Small deterministic PRNG so a paper always gets the same cover. */
function seeded(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++)
    h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

// One palette for every cover: deep ink-green with soft cedar light.
// Papers differ by composition and line pattern, not by colour.
const PALETTE = ['#0f1a17', '#1f5a46', '#3d8a6e', '#9cc4b2'] as const;

/**
 * Generative paper cover: a seeded line pattern over soft cedar light.
 * Every paper is recognisable at a glance without hosting any images.
 */
export function PaperCover({
  seed,
  className,
  pattern = true,
}: {
  seed: string;
  topic?: string;
  className?: string;
  pattern?: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const rand = seeded(seed);
  const [deep, bright, accent, light] = PALETTE;
  const blobs = [bright, accent, light, bright].map((fill, i) => ({
    fill,
    cx: 20 + rand() * 360,
    cy: 10 + rand() * 230,
    r: 70 + rand() * (i === 0 ? 120 : 80),
    o: i === 2 ? 0.35 : 0.7,
  }));
  const kind = Math.floor(rand() * 4);
  const ox = 60 + rand() * 280;
  const oy = 40 + rand() * 170;

  return (
    <svg
      viewBox="0 0 400 250"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className={cn('block h-full w-full', className)}
    >
      <defs>
        <filter id={`b${uid}`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="38" />
        </filter>
        <filter id={`g${uid}`}>
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.9"
            numOctaves="2"
            stitchTiles="stitch"
          />
          <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.35 0" />
        </filter>
      </defs>
      <rect width="400" height="250" fill={deep} />
      <g filter={`url(#b${uid})`}>
        {blobs.map((b, i) => (
          <circle
            key={i}
            cx={b.cx}
            cy={b.cy}
            r={b.r}
            fill={b.fill}
            opacity={b.o}
          />
        ))}
      </g>
      {pattern && (
        <g fill="none" stroke="#fff" strokeOpacity="0.22" strokeWidth="1">
          {kind === 0 &&
            Array.from({ length: 9 }, (_, i) => (
              <circle key={i} cx={ox} cy={oy} r={18 + i * 22} />
            ))}
          {kind === 1 &&
            Array.from({ length: 8 }, (_, i) => (
              <path
                key={i}
                d={`M-10 ${40 + i * 26} C 100 ${10 + i * 26 + rand() * 40}, 280 ${70 + i * 26 - rand() * 40}, 410 ${30 + i * 26}`}
              />
            ))}
          {kind === 2 &&
            Array.from({ length: 10 }, (_, r) =>
              Array.from({ length: 16 }, (_, c) => (
                <circle
                  key={`${r}-${c}`}
                  cx={14 + c * 26}
                  cy={12 + r * 26}
                  r={1.4}
                  fill="#fff"
                  fillOpacity={0.35}
                  stroke="none"
                />
              )),
            )}
          {kind === 3 &&
            Array.from({ length: 7 }, (_, i) => (
              <rect
                key={i}
                x={ox - 20 - i * 18}
                y={oy - 14 - i * 12}
                width={40 + i * 36}
                height={28 + i * 24}
                rx={6 + i * 3}
              />
            ))}
        </g>
      )}
      <rect
        width="400"
        height="250"
        filter={`url(#g${uid})`}
        opacity="0.5"
        style={{ mixBlendMode: 'overlay' }}
      />
    </svg>
  );
}

export function TopicChip({
  topic,
  className,
}: {
  topic: string | null; // null = untagged: no chip
  className?: string;
}) {
  const topicName = useTopicName();
  if (!topic) return null;
  return (
    <span
      className={cn('text-xs font-medium text-muted-foreground', className)}
    >
      {topicName(topic)}
    </span>
  );
}
