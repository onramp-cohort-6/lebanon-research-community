import { z } from 'zod';

// PUT /me/email-preferences: the choices being changed, and where. A choice
// left out keeps its saved value, so a page loaded before an unsubscribe link
// was used can never turn that category back on.
export const emailPreferencesUpdateRequestSchema = z
  .object({
    notifications: z.boolean().optional(),
    clubUpdates: z.boolean().optional(),
    news: z.boolean().optional(),
    source: z.enum(['POPOVER', 'SETTINGS']),
  })
  .refine(
    (b) =>
      b.notifications !== undefined ||
      b.clubUpdates !== undefined ||
      b.news !== undefined,
    { message: 'Name at least one choice to change' },
  );
export type EmailPreferencesUpdateRequest = z.infer<
  typeof emailPreferencesUpdateRequestSchema
>;
