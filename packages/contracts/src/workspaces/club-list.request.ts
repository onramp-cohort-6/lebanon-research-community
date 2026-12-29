import { z } from 'zod';
import { subtopicSlugSchema } from '../catalog/subtopic-slug.schema';
import { joinPolicySchema } from './join-policy.schema';

// Query for GET /clubs
export const clubListRequestSchema = z.object({
  q: z.string().trim().max(100).optional(),
  subtopic: subtopicSlugSchema.optional(),
  joinPolicy: joinPolicySchema.optional(),
  // "true" for only the clubs the caller is not in and can join or ask to join
  joinable: z.stringbool().optional(),
  sort: z.enum(['score', 'members', 'newest']).default('score'),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type ClubListRequest = z.input<typeof clubListRequestSchema>;
