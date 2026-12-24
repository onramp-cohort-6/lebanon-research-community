import { z } from 'zod';

// Query for GET /institutions/leaderboard
export const institutionLeaderboardRequestSchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(10),
});
export type InstitutionLeaderboardRequest = z.infer<
  typeof institutionLeaderboardRequestSchema
>;
