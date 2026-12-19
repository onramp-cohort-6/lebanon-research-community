import { z } from 'zod';

// PUT replaces the whole rating: a sub-score left out or null is stored as null
const subScore = z.number().int().min(1).max(5).nullable().optional();

// PUT /clubs/:slug/rating: creates or replaces the caller's rating (one per
// member per club) and returns ClubDetailResponse. A blank review is stored
// as null.
export const clubRatingCreateRequestSchema = z.object({
  stars: z.number().int().min(1, 'Pick a rating').max(5),
  clarity: subScore,
  activity: subScore,
  mentorship: subScore,
  review: z.string().trim().max(1000).nullable().optional(),
});
export type ClubRatingCreateRequest = z.infer<
  typeof clubRatingCreateRequestSchema
>;
