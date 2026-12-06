import { z } from 'zod';
import { dateSchema } from '../common';
import { aiFeatureSchema } from './ai-feature.schema';

// GET /workspaces/:id/ai/usage: monthly model calls against the club's quota
export const aiUsageResponseSchema = z.object({
  periodStart: dateSchema,
  periodEnd: dateSchema,
  used: z.number().int(),
  limit: z.number().int(),
  byFeature: z.array(
    z.object({ feature: aiFeatureSchema, count: z.number().int() }),
  ),
});
export type AiUsageResponse = z.infer<typeof aiUsageResponseSchema>;
