import { z } from 'zod';
import { clubCardResponseSchema } from './club-card.response';

export const clubListResponseSchema = z.object({
  clubs: z.array(clubCardResponseSchema),
  total: z.number().int(),
  platformAverage: z.number(), // C in the Bayesian formula
});
export type ClubListResponse = z.infer<typeof clubListResponseSchema>;
