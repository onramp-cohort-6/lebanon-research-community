import { z } from 'zod';
import { achievementTypeSchema } from './achievement-type.schema';

// POST /achievements, and PATCH /achievements/:id (the whole entry again).
// An entry starts SELF_REPORTED; naming an institution does not ask it yet.
export const achievementCreateRequestSchema = z
  .object({
    type: achievementTypeSchema,
    title: z.string().trim().min(3, 'Enter a title').max(300),
    year: z.coerce.number().int().min(1950).max(2100),
    proofUrl: z.url('Enter a valid DOI or URL').optional().or(z.literal('')),
    institutionId: z.uuid().optional(),
    // A faculty or department of that institution, asked instead of the whole
    unitId: z.uuid().optional(),
  })
  .refine((v) => !v.unitId || v.institutionId, {
    message: 'Pick the institution of this unit',
    path: ['unitId'],
  });
export type AchievementCreateRequest = z.infer<
  typeof achievementCreateRequestSchema
>;

// An edit of an entry that was already asked sends it back to PENDING
export const achievementUpdateRequestSchema = achievementCreateRequestSchema;
export type AchievementUpdateRequest = AchievementCreateRequest;
