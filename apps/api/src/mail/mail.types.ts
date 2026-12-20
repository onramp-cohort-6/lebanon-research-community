import type { MagicLinkEmailProps } from '@repo/emails';

/**
 * One member per email, keyed by `template`. A new email adds its member here
 * and its component in `packages/emails`.
 */
export type MailJob = {
  template: 'magic-link';
  to: string;
  props: MagicLinkEmailProps;
};
