import { z } from 'zod';
import { dateSchema } from '../common';
import { aiModeSchema } from './ai-mode.schema';
import { citationSchema } from './citation.schema';

// GET /workspaces/:id/papers/:paperId/ai/:mode for private copies, and
// GET /papers/:id/ai/:mode for public papers (streamed over SSE in production)
export const paperSummaryResponseSchema = z.object({
  mode: aiModeSchema,
  cached: z.boolean(),
  generatedAt: dateSchema,
  blocks: z.array(
    z.object({
      heading: z.string(),
      points: z.array(
        z.object({ text: z.string(), citations: z.array(citationSchema) }),
      ),
    }),
  ),
});
export type PaperSummaryResponse = z.infer<typeof paperSummaryResponseSchema>;
