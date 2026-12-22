import { z } from 'zod';
import { summaryPointSchema } from './paper-summary.response';

// The `point` event of the ask stream (task-27): one point of the answer
export const askPointEventSchema = z.object({ point: summaryPointSchema });
export type AskPointEvent = z.infer<typeof askPointEventSchema>;
