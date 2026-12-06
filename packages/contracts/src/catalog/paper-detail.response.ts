import { z } from 'zod';
import { citationSchema } from '../ai/citation.schema';
import { paperCardResponseSchema } from './paper-card.response';

// GET /papers/:id (public paper page)
export const paperDetailResponseSchema = paperCardResponseSchema.extend({
  abstract: z.string(),
  doi: z.string().nullable(),
  // Public AI overview of a public paper; private drafts never get one
  overview: z.array(
    z.object({
      heading: z.string(),
      points: z.array(
        z.object({ text: z.string(), citations: z.array(citationSchema) }),
      ),
    }),
  ),
  similar: z.array(paperCardResponseSchema),
});
export type PaperDetailResponse = z.infer<typeof paperDetailResponseSchema>;
