import type { EmailCategory } from '@repo/contracts';

/** How long after an answer or a dismissal the popover may come back. */
export const PROMPT_INTERVAL_DAYS = 60;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface Choices {
  notifications: boolean;
  clubUpdates: boolean;
  news: boolean;
}

/** Ask an onboarded user who never agreed to anything, at most once every 60 days. */
export function shouldAsk(
  p: {
    onboarded: boolean;
    agreedAt: Date | null;
    promptedAt: Date | null;
  },
  now: Date,
): boolean {
  if (!p.onboarded) return false;
  if (p.agreedAt) return false;
  if (!p.promptedAt) return true;
  return (
    now.getTime() - p.promptedAt.getTime() >= PROMPT_INTERVAL_DAYS * DAY_MS
  );
}

const CATEGORY_KEYS: [EmailCategory, keyof Choices][] = [
  ['NOTIFICATIONS', 'notifications'],
  ['CLUB_UPDATES', 'clubUpdates'],
  ['NEWS', 'news'],
];

/** The categories whose value changed, for the consent log. */
export function consentChanges(
  before: Choices,
  after: Choices,
): { category: EmailCategory; granted: boolean }[] {
  return CATEGORY_KEYS.filter(([, key]) => before[key] !== after[key]).map(
    ([category, key]) => ({ category, granted: after[key] }),
  );
}
