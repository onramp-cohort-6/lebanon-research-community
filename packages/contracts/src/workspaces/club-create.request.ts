import { z } from 'zod';
import { joinPolicySchema } from './join-policy.schema';

// POST /clubs. The creator becomes the club's ADMIN; the slug comes from the
// name. Topics are added later (task-25).
export const clubCreateRequestSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(120),
  description: z.string().trim().max(2000).default(''),
  cadence: z.string().trim().max(80).default(''), // "Weekly", "Every other Thursday"
  city: z
    .string()
    .trim()
    .max(80)
    .transform((v) => v || null)
    .nullable()
    .default(null), // null = online only
  joinPolicy: joinPolicySchema.default('APPROVAL_REQUIRED'),
});
export type ClubCreateRequest = z.input<typeof clubCreateRequestSchema>;
// After parsing: the defaults filled in, a blank city as null
export type ClubCreateBody = z.output<typeof clubCreateRequestSchema>;
