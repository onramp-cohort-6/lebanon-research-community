import { z } from 'zod';

// The `chat` event of the ask stream (task-27): sent first, so the web knows a
// new chat's id before the answer starts
export const askChatEventSchema = z.object({
  chatId: z.uuid(),
  title: z.string(),
});
export type AskChatEvent = z.infer<typeof askChatEventSchema>;
