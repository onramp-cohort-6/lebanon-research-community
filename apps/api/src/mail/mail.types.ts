import type { EmailCategory } from '@repo/contracts';
import type {
  ClubUpdatesEmailProps,
  InvitationEmailProps,
  MagicLinkEmailProps,
  NotificationEmailProps,
} from '@repo/emails';

/**
 * One member per email, keyed by `template`. A new email adds its member here
 * and its component in `packages/emails`.
 */
export type MailJob = (
  | { template: 'magic-link'; props: MagicLinkEmailProps }
  | { template: 'notification'; props: NotificationEmailProps }
  | { template: 'club-updates'; props: ClubUpdatesEmailProps }
  | { template: 'invitation'; props: InvitationEmailProps }
) & {
  to: string;
  /**
   * Set on every email the person consented to (not sign-in, not an
   * invitation): adds the unsubscribe footer and the List-Unsubscribe headers.
   */
  unsubscribe?: { userId: string; category: EmailCategory };
};

/**
 * The invitation job (task-14). A job about a club carries its workspaceId,
 * and the worker reads the rest inside that club's scope. Only the token
 * travels here: the database keeps just its hash.
 */
export interface SendInvitationJobData {
  workspaceId: string;
  invitedById: string;
  invitationId: string;
  token: string;
}

/** The sign-in job's payload before task-77 (see LEGACY_SEND_MAGIC_LINK). */
export interface LegacyMagicLinkJobData {
  email: string;
  magicLink: string;
  userName?: string;
  isNewAccount?: boolean;
}
