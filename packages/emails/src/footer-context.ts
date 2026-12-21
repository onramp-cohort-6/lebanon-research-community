import { createContext } from 'react';

/** What an email footer needs to let the reader stop this kind of email. */
export interface EmailFooterOptions {
  /** The page that confirms and performs the unsubscribe. */
  unsubscribeUrl: string;
  settingsUrl: string;
  /** The category as it reads in "you turned on ...", such as "club updates". */
  categoryLabel: string;
}

/** Null for transactional emails (sign-in), which have no unsubscribe line. */
export const EmailFooterContext = createContext<EmailFooterOptions | null>(
  null,
);
