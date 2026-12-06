import { z } from 'zod';
import { notificationResponseSchema } from './notification.response';

// GET /me/notifications (newest first). PUT /me/notifications/read marks all read.
export const notificationListResponseSchema = z.object({
  notifications: z.array(notificationResponseSchema),
  unreadCount: z.number().int(),
});
export type NotificationListResponse = z.infer<
  typeof notificationListResponseSchema
>;
