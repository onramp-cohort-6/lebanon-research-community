import type { EmailCategory } from '@repo/contracts';
import type { MagicLinkEmailProps } from '@repo/emails';

/**
 * One member per email, keyed by `template`. A new email adds its member here
 * and its component in `packages/emails`.
 */
export type MailJob = {
  template: 'magic-link';
  to: string;
  props: MagicLinkEmailProps;
  /**
   * Set on every email the person consented to (not sign-in, not an
   * invitation): adds the unsubscribe footer and the List-Unsubscribe headers.
   */
  unsubscribe?: { userId: string; category: EmailCategory };
};
