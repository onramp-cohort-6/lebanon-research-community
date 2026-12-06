import { z } from 'zod';

// POST /me/achievements/extract: pasted CV text, a DOI or a reference list
export const achievementExtractRequestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(10, 'Paste a CV, a DOI or a reference')
    .max(20000),
});
export type AchievementExtractRequest = z.infer<
  typeof achievementExtractRequestSchema
>;
