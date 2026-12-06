import { z } from 'zod';
import { paperCardResponseSchema } from './paper-card.response';

// A paper plus one sentence explaining why it was chosen for the caller
export const paperMatchSchema = z.object({
  paper: paperCardResponseSchema,
  reason: z.string(),
});
export type PaperMatch = z.infer<typeof paperMatchSchema>;
