import { z } from 'zod';

// SELF_REPORTED -> PENDING -> VERIFIED | REJECTED
export const achievementStatusSchema = z.enum([
  'SELF_REPORTED',
  'PENDING',
  'VERIFIED',
  'REJECTED',
]);
export type AchievementStatus = z.infer<typeof achievementStatusSchema>;
