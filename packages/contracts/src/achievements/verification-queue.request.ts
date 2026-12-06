import { z } from 'zod';
import { achievementTypeSchema } from './achievement-type.schema';

// GET /achievements/verification-queue (organization admins only; 403 otherwise)
export const verificationQueueRequestSchema = z.object({
  status: z.enum(['PENDING', 'VERIFIED', 'REJECTED']).default('PENDING'),
  institutionId: z.uuid().optional(), // one of the institutions the caller administers
  type: achievementTypeSchema.optional(),
  q: z.string().trim().max(200).optional(), // researcher name or title
});
export type VerificationQueueRequest = z.input<
  typeof verificationQueueRequestSchema
>;
