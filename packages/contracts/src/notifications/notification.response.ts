import { z } from 'zod';
import { dateSchema } from '../common';

export const notificationKindSchema = z.enum([
  'CONNECTION_REQUEST',
  'CONNECTION_ACCEPTED',
  'JOIN_REQUEST',
  'JOIN_APPROVED',
  'JOIN_REFUSED',
  'ROLE_CHANGED',
  'ACHIEVEMENT_VERIFIED',
  'ACHIEVEMENT_REJECTED',
  'PAPER_ACCEPTED',
  'PAPER_REFUSED',
]);
export type NotificationKind = z.infer<typeof notificationKindSchema>;

export const notificationResponseSchema = z.object({
  id: z.uuid(),
  kind: notificationKindSchema,
  text: z.string(), // plain sentence, e.g. "Layla Haddad asked to connect with you"
  href: z.string(), // in-app path
  read: z.boolean(),
  createdAt: dateSchema,
});
export type NotificationResponse = z.infer<typeof notificationResponseSchema>;
