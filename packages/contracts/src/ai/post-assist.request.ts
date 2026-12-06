import { z } from 'zod';
import { postAssistActionSchema } from './post-assist-action.schema';

// POST /ai/post-assist
export const postAssistRequestSchema = z
  .object({
    action: postAssistActionSchema,
    body: z.string().max(3000).default(''),
    paperId: z.uuid().optional(),
  })
  .refine((v) => v.action === 'FROM_PAPER' || v.body.trim().length > 0, {
    message: 'Write a few words first',
    path: ['body'],
  })
  .refine((v) => v.action !== 'FROM_PAPER' || v.paperId, {
    message: 'Attach a paper first',
    path: ['paperId'],
  });
export type PostAssistRequest = z.infer<typeof postAssistRequestSchema>;
