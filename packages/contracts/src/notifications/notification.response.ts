import { z } from 'zod';
import { dateSchema } from '../common';

export const notificationKindSchema = z.enum([
  'COMMENT',
  'REACTION',
  'JOIN_REQUEST',
  'ACHIEVEMENT_VERIFIED',
  'SESSION_REMINDER',
  'CONNECTION',
]);
export type NotificationKind = z.infer<typeof notificationKindSchema>;

export const notificationResponseSchema = z.object({
  id: z.uuid(),
  kind: notificationKindSchema,
  text: z.string(), // plain sentence, e.g. "Layla Haddad commented on your post"
  href: z.string(), // in-app path
  read: z.boolean(),
  createdAt: dateSchema,
});
export type NotificationResponse = z.infer<typeof notificationResponseSchema>;
