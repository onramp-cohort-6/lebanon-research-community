import type { EmailCategory } from '@repo/contracts';
import type { MagicLinkEmailProps, NotificationEmailProps } from '@repo/emails';

/**
 * One member per email, keyed by `template`. A new email adds its member here
 * and its component in `packages/emails`.
 */
export type MailJob = (
  | { template: 'magic-link'; props: MagicLinkEmailProps }
  | { template: 'notification'; props: NotificationEmailProps }
) & {
  to: string;
  /**
   * Set on every email the person consented to (not sign-in, not an
   * invitation): adds the unsubscribe footer and the List-Unsubscribe headers.
   */
  unsubscribe?: { userId: string; category: EmailCategory };
};
