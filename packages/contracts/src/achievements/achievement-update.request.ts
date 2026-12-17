import { z } from 'zod';
import { achievementCreateRequestSchema } from './achievement-create.request';

// PATCH /achievements/:id: the whole entry again, same shape as a new one.
// An edit of an entry that was already asked sends it back to PENDING.
export const achievementUpdateRequestSchema = achievementCreateRequestSchema;
export type AchievementUpdateRequest = z.infer<
  typeof achievementUpdateRequestSchema
>;
