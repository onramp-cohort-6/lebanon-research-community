import { z } from 'zod';
import { dateSchema } from '../common';
import { institutionSummarySchema } from './institution-summary.schema';

// GET /institutions/leaderboard: institutions by verified achievements in the
// last 12 months, as of the last nightly count
export const institutionLeaderboardResponseSchema = z.object({
  computedAt: dateSchema.nullable(), // null when no institution is ranked
  institutions: z.array(
    institutionSummarySchema.extend({
      rank: z.number().int().positive(), // ties share a rank
      verifiedCount: z.number().int().positive(),
    }),
  ),
});
export type InstitutionLeaderboardResponse = z.infer<
  typeof institutionLeaderboardResponseSchema
>;
