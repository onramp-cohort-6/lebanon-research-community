import { z } from 'zod';

// The author always reviews the text before posting; nothing is published by AI
export const postAssistResponseSchema = z.object({
  body: z.string(),
});
export type PostAssistResponse = z.infer<typeof postAssistResponseSchema>;
