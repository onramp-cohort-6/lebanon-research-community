import { z } from 'zod';
import { paperMatchSchema } from './paper-match.schema';

// GET /me/recommendations: papers suggested from the caller's topics, clubs,
// reading lists and connections. Every suggestion says why.
export const recommendationListResponseSchema = z.object({
  papers: z.array(paperMatchSchema),
});
export type RecommendationListResponse = z.infer<
  typeof recommendationListResponseSchema
>;
