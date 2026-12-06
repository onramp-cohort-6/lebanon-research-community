import { z } from 'zod';
import { dateSchema } from '../common';
import { institutionSummarySchema } from '../researchers/institution-summary.schema';
import { achievementStatusSchema } from './achievement-status.schema';
import { achievementTypeSchema } from './achievement-type.schema';

export const achievementResponseSchema = z.object({
  id: z.uuid(),
  type: achievementTypeSchema,
  title: z.string(),
  year: z.number().int(),
  proofUrl: z.url().nullable(),
  institution: institutionSummarySchema.nullable(),
  status: achievementStatusSchema,
  verifiedAt: dateSchema.nullable(),
  rejectionReason: z.string().nullable(),
  owner: z.object({ id: z.uuid(), name: z.string() }),
});
export type AchievementResponse = z.infer<typeof achievementResponseSchema>;
