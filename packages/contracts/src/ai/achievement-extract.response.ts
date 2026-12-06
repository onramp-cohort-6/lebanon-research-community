import { z } from 'zod';
import { achievementTypeSchema } from '../achievements';

// Candidates only: the user reviews each one before it is logged
export const achievementExtractResponseSchema = z.object({
  candidates: z.array(
    z.object({
      type: achievementTypeSchema,
      title: z.string(),
      year: z.number().int(),
      venue: z.string().nullable(),
      proofUrl: z.string().nullable(),
      confidence: z.enum(['HIGH', 'MEDIUM', 'LOW']),
    }),
  ),
});
export type AchievementExtractResponse = z.infer<
  typeof achievementExtractResponseSchema
>;
