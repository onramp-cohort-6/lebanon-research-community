export const MAIL_QUEUE = 'mail';

export const MAIL_JOBS = {
  SEND_EMAIL: 'send-email',
} as const;

// Sender for every email; override with MAIL_FROM
export const DEFAULT_MAIL_FROM = 'no-reply@cedarscholar.local';
