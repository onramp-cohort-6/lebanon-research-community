export const NOTIFICATIONS_QUEUE = 'notifications';

export const NOTIFICATIONS_JOBS = {
  EMAIL: 'email',
  SWEEP: 'sweep',
} as const;

/** The email job: which notification to send, and its club (null if none). */
export interface NotificationEmailJob {
  notificationId: string;
  workspaceId: string | null;
}

/** How often the sweeper looks for emails the queue missed. */
export const SWEEP_EVERY_MS = 5 * 60_000;
/** A PENDING email younger than this still has its job on the way. */
export const SWEEP_GRACE_MS = 2 * 60_000;
export const SWEEP_BATCH = 500;
