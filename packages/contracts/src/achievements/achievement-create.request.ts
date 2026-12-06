import { z } from 'zod';
import { achievementTypeSchema } from './achievement-type.schema';

// POST /achievements
export const achievementCreateRequestSchema = z.object({
  type: achievementTypeSchema,
  title: z.string().trim().min(3, 'Enter a title').max(300),
  year: z.coerce.number().int().min(1950).max(2100),
  proofUrl: z.url('Enter a valid DOI or URL').optional().or(z.literal('')),
  institutionId: z.uuid().optional(),
});
export type AchievementCreateRequest = z.infer<
  typeof achievementCreateRequestSchema
>;
