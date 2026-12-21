import { z } from 'zod';
import { summaryPointSchema } from './paper-summary.response';

// The `point` event of a reading mode's stream (task-22): one point, under the
// heading it belongs to. See paper-summary.response.ts for the other events.
export const readingPointEventSchema = z.object({
  heading: z.string(),
  point: summaryPointSchema,
});
export type ReadingPointEvent = z.infer<typeof readingPointEventSchema>;

// The `error` event: what the reader may be told
export const readingErrorEventSchema = z.object({ message: z.string() });
export type ReadingErrorEvent = z.infer<typeof readingErrorEventSchema>;
