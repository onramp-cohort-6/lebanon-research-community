import { z } from 'zod';
import { dateSchema } from '../common';
import { summaryPointSchema } from './paper-summary.response';

// GET /workspaces/:id/papers/:paperId/chats/:chatId: a saved chat. A USER
// message has `text`; an ASSISTANT one has `points`, `grounded` and a status
// (a FAILED answer is kept so the chat shows it; its one point is the message).
export const paperChatMessageSchema = z.object({
  id: z.uuid(),
  role: z.enum(['USER', 'ASSISTANT']),
  text: z.string().optional(),
  points: z.array(summaryPointSchema).optional(),
  grounded: z.boolean().optional(),
  status: z.enum(['READY', 'FAILED']),
  createdAt: dateSchema,
});
export type PaperChatMessage = z.infer<typeof paperChatMessageSchema>;

export const paperChatResponseSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  messages: z.array(paperChatMessageSchema),
});
export type PaperChatResponse = z.infer<typeof paperChatResponseSchema>;
