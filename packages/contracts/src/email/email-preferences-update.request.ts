import { z } from 'zod';

// PUT /me/email-preferences: the full set of choices, and where they were made
export const emailPreferencesUpdateRequestSchema = z.object({
  notifications: z.boolean(),
  clubUpdates: z.boolean(),
  news: z.boolean(),
  source: z.enum(['POPOVER', 'SETTINGS']),
});
export type EmailPreferencesUpdateRequest = z.infer<
  typeof emailPreferencesUpdateRequestSchema
>;
