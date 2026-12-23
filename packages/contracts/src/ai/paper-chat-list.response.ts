import { z } from 'zod';
import { dateSchema } from '../common';

// GET /workspaces/:id/papers/:paperId/chats: the caller's own chats on this
// paper, newest first
export const paperChatListItemSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  updatedAt: dateSchema,
  messageCount: z.number().int(),
});
export type PaperChatListItem = z.infer<typeof paperChatListItemSchema>;

export const paperChatListResponseSchema = z.array(paperChatListItemSchema);
export type PaperChatListResponse = z.infer<typeof paperChatListResponseSchema>;
