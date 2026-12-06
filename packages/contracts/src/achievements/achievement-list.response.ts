import { z } from 'zod';
import { achievementResponseSchema } from './achievement.response';

// GET /achievements/mine
export const achievementListResponseSchema = z.object({
  achievements: z.array(achievementResponseSchema),
  total: z.number().int(),
});
export type AchievementListResponse = z.infer<
  typeof achievementListResponseSchema
>;
