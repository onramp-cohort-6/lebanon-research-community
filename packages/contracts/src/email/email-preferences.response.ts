import { z } from 'zod';

export const emailCategorySchema = z.enum([
  'NOTIFICATIONS',
  'CLUB_UPDATES',
  'NEWS',
]);
export type EmailCategory = z.infer<typeof emailCategorySchema>;

// GET/PUT /me/email-preferences
export const emailPreferencesResponseSchema = z.object({
  notifications: z.boolean(),
  clubUpdates: z.boolean(),
  news: z.boolean(),
  askNow: z.boolean(), // show the consent popover now
});
export type EmailPreferencesResponse = z.infer<
  typeof emailPreferencesResponseSchema
>;
