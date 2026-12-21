import { Injectable, Logger } from '@nestjs/common';
import type { EmailCategory } from '@repo/contracts';
import {
  signUnsubscribe,
  verifyUnsubscribe,
} from '../email-preferences/unsubscribe-token';

// Used only outside production, when EMAIL_LINK_SECRET is unset
const DEV_SECRET = 'dev-only-email-link-secret-change-me-0123456789';
const DEFAULT_API_URL = 'http://localhost:3001';

/** How each category reads in "you turned on ...", and on the unsubscribe page. */
export const CATEGORY_LABELS: Record<EmailCategory, string> = {
  NOTIFICATIONS: 'notifications',
  CLUB_UPDATES: 'club updates',
  NEWS: 'news and offers',
};

let warnedAboutDevSecret = false;

/**
 * Builds and checks the unsubscribe links. It needs only the environment, so
 * both the mail worker and the preferences service can use it with no module
 * depending on the other.
 */
@Injectable()
export class UnsubscribeLinks {
  private readonly logger = new Logger(UnsubscribeLinks.name);

  /** pageUrl is the web page; oneClickUrl is for the List-Unsubscribe header. */
  build(
    userId: string,
    category: EmailCategory,
  ): { pageUrl: string; oneClickUrl: string } {
    const token = encodeURIComponent(
      signUnsubscribe(userId, category, this.secret()),
    );
    const apiUrl = process.env.API_URL || DEFAULT_API_URL;
    return {
      pageUrl: `${process.env.APP_URL}/email/unsubscribe?token=${token}`,
      oneClickUrl: `${apiUrl}/email/unsubscribe?token=${token}`,
    };
  }

  verify(token: string): { userId: string; category: EmailCategory } | null {
    return verifyUnsubscribe(token, this.secret());
  }

  private secret(): string {
    const configured = process.env.EMAIL_LINK_SECRET;
    if (configured) return configured;
    if (!warnedAboutDevSecret) {
      warnedAboutDevSecret = true;
      this.logger.warn(
        'EMAIL_LINK_SECRET is not set: unsubscribe links use a public development secret.',
      );
    }
    return DEV_SECRET;
  }
}
