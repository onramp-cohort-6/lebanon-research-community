export const CLUB_UPDATES_QUEUE = 'club-updates';

export const CLUB_UPDATES_JOBS = {
  /** Fans out one `send` job per person with Club updates turned on. */
  PLAN: 'plan',
  SEND: 'send',
} as const;

export const CLUB_UPDATES_SCHEDULER = 'club-updates-daily';

/** Rows per club and kind in one email; the rest is a click away on the club page. */
export const ITEMS_PER_CLUB = 10;

/** People read from email_preference per page by the plan job. */
export const PLAN_PAGE_SIZE = 500;

/** The email goes out at 08:00 in Beirut and covers the 24 hours before. */
export const SUMMARY_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * `day` and the window [since, until) are fixed by the plan job from the
 * scheduled time, so a late run or a retry covers the same window and later
 * changes wait for the next day's email.
 */
export interface SendJobData {
  userId: string;
  day: string;
  since: string;
  until: string;
}
