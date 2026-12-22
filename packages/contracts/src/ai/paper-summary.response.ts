import { z } from 'zod';
import { dateSchema } from '../common';
import { aiModeSchema } from './ai-mode.schema';
import { citationSchema } from './citation.schema';

// GET /workspaces/:id/papers/:paperId/ai/:mode for private copies, and
// GET /papers/:id/ai/:mode for public papers.
//
// The workspace route always answers as Server-Sent Events (task-22):
//   event: point  data: ReadingPointEvent      one per point, as it is written
//   event: done   data: PaperSummaryResponse   the whole answer; the only event
//                                              of a cached one (cached: true)
//   event: error  data: ReadingErrorEvent      the answer could not be made
//   : keep-alive                               a comment every 15 s while the
//                                              stream is open; not an event
// Only errors found before the stream starts (404, 409, 400, and the guard's
// 403/404 and the rate limiter's 429) are the usual JSON; a monthly quota
// refusal, a wait that runs out, a cut-short answer and a failed generation
// arrive as an `error` event.
export const summaryPointSchema = z.object({
  text: z.string(),
  citations: z.array(citationSchema),
});
export type SummaryPoint = z.infer<typeof summaryPointSchema>;

export const paperSummaryResponseSchema = z.object({
  mode: aiModeSchema,
  cached: z.boolean(),
  generatedAt: dateSchema,
  blocks: z.array(
    z.object({
      heading: z.string(),
      points: z.array(summaryPointSchema),
    }),
  ),
});
export type PaperSummaryResponse = z.infer<typeof paperSummaryResponseSchema>;
