import { z } from 'zod';

export const achievementTypeSchema = z.enum([
  'PUBLICATION',
  'GRANT',
  'AWARD',
  'PATENT',
  'CONFERENCE',
  'DATASET',
]);
export type AchievementType = z.infer<typeof achievementTypeSchema>;
