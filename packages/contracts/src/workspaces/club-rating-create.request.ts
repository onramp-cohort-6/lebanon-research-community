import { z } from 'zod';

const subScore = z.number().int().min(1).max(5).optional();

// PUT /clubs/:slug/rating (one per member, editable)
export const clubRatingCreateRequestSchema = z.object({
  stars: z.number().int().min(1, 'Pick a rating').max(5),
  clarity: subScore,
  activity: subScore,
  mentorship: subScore,
  review: z.string().trim().max(1000).optional(),
});
export type ClubRatingCreateRequest = z.infer<
  typeof clubRatingCreateRequestSchema
>;
