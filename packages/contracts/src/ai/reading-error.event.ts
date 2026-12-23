import { z } from 'zod';

// The `error` event of a reading mode's stream (task-22): what the reader may
// be told. See paper-summary.response.ts for the other events.
export const readingErrorEventSchema = z.object({ message: z.string() });
export type ReadingErrorEvent = z.infer<typeof readingErrorEventSchema>;
