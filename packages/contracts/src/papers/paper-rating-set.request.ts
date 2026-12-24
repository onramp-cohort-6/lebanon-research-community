import { z } from 'zod';

// PUT /workspaces/:workspaceId/papers/:paperId/rating: creates or replaces the
// caller's rating (one per member per paper) and returns PaperRatingResponse.
export const paperRatingSetRequestSchema = z.object({
  stars: z.number().int().min(1).max(5),
});
export type PaperRatingSetRequest = z.infer<typeof paperRatingSetRequestSchema>;
