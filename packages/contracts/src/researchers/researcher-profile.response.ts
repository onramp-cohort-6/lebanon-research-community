import { z } from 'zod';
import { achievementResponseSchema } from '../achievements/achievement.response';
import { connectionStatusSchema } from './connection-status.schema';
import { institutionSummarySchema } from './institution-summary.schema';
import { researcherSummaryResponseSchema } from './researcher-summary.response';

// GET /researchers/:id (public profile)
export const researcherProfileResponseSchema =
  researcherSummaryResponseSchema.extend({
    bio: z.string().nullable(),
    orcid: z.string().nullable(),
    scholarUrl: z.url().nullable(),
    website: z.url().nullable(),
    affiliations: z.array(
      z.object({
        institution: institutionSummarySchema,
        role: z.string(),
        isPrimary: z.boolean(),
      }),
    ),
    achievements: z.array(achievementResponseSchema),
    // Directory information only: never papers or notes
    clubs: z.array(
      z.object({ id: z.uuid(), slug: z.string(), name: z.string() }),
    ),
    connectionStatus: connectionStatusSchema,
    // The request to answer when connectionStatus is PENDING_RECEIVED
    connectionRequestId: z.uuid().nullable(),
  });
export type ResearcherProfileResponse = z.infer<
  typeof researcherProfileResponseSchema
>;
