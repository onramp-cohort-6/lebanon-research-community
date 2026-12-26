import { z } from 'zod';
import { paperCardResponseSchema } from './paper-card.response';

// GET /papers/:id (public paper page)
export const paperDetailResponseSchema = paperCardResponseSchema.extend({
  abstract: z.string(),
  doi: z.string().nullable(),
  similar: z.array(paperCardResponseSchema),
});
export type PaperDetailResponse = z.infer<typeof paperDetailResponseSchema>;
