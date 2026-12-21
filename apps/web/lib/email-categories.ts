import type { EmailCategory, EmailPreferencesResponse } from '@repo/contracts';

type Choice = 'notifications' | 'clubUpdates' | 'news';

// The three kinds of email, worded the same in the popover and in Settings
export const EMAIL_CATEGORIES: {
  key: Choice;
  label: string;
  description: string;
}[] = [
  {
    key: 'notifications',
    label: 'Notifications',
    description:
      'Connection requests, join decisions and verification results.',
  },
  {
    key: 'clubUpdates',
    label: 'Club updates',
    description: 'A daily summary of new sessions and papers in your clubs.',
  },
  {
    key: 'news',
    label: 'News and offers',
    description: 'CedarScholar announcements, new features and events.',
  },
];

export type EmailChoices = Pick<EmailPreferencesResponse, Choice>;

// The API's category names, for the unsubscribe page
export const EMAIL_CATEGORY_LABELS: Record<EmailCategory, string> = {
  NOTIFICATIONS: 'Notifications',
  CLUB_UPDATES: 'Club updates',
  NEWS: 'News and offers',
};
