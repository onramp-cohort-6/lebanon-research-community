export const MAIL_QUEUE = 'mail';

export const MAIL_JOBS = {
  SEND_EMAIL: 'send-email',
  /**
   * An invitation to a club (task-14). It carries only the club, the admin
   * and the token: the worker reads the rest inside that club's scope, so a
   * withdrawn or replaced invitation sends nothing.
   */
  SEND_INVITATION: 'send-invitation',
  /**
   * The sign-in job queued before task-77, with a flat payload. A job still
   * waiting in Redis from before the upgrade is delivered, not dropped.
   */
  LEGACY_SEND_MAGIC_LINK: 'send-magic-link',
} as const;

// Sender for every email; override with MAIL_FROM
export const DEFAULT_MAIL_FROM = 'no-reply@cedarscholar.local';
