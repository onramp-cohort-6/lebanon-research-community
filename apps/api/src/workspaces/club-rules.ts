import type { MembershipRole } from '@repo/db';

const SLUG_BASE_MAX = 60; // leaves room for "-" and a suffix within the 80 limit

/**
 * A URL slug from a club name, in the format the database checks
 * (`^[a-z0-9]+(-[a-z0-9]+)*$`): accents dropped, anything else becomes a
 * dash. A name with no Latin letters or digits (Arabic, for one) gives "club",
 * and the caller adds a suffix when a slug is taken.
 */
export function slugFromName(name: string): string {
  const base = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, SLUG_BASE_MAX)
    .replace(/^-+|-+$/g, '');
  return base || 'club';
}

/** The mean of a club's ratings, or null before the first one. */
export function ratingAverage(count: number, sum: number): number | null {
  return count > 0 ? sum / count : null;
}

/** Why the caller cannot rate the club, or null when they can (task-16). */
export function rateBlockedReason(
  role: MembershipRole | null,
): 'NOT_MEMBER' | 'IS_ADMIN' | null {
  if (role === null) return 'NOT_MEMBER';
  return role === 'ADMIN' ? 'IS_ADMIN' : null;
}
