import { z } from 'zod';

// A club's ratings of one paper (task-34). average is the plain mean, rounded to
// one decimal, and null while count is 0; mine is the caller's own stars.
export const paperRatingResponseSchema = z.object({
  average: z.number().min(1).max(5).nullable(),
  count: z.number().int().min(0),
  mine: z.number().int().min(1).max(5).nullable(),
});
export type PaperRatingResponse = z.infer<typeof paperRatingResponseSchema>;
