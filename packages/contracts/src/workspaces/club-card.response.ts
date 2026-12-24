import { z } from 'zod';
import { joinPolicySchema } from './join-policy.schema';
import { workspaceKindSchema } from './workspace-kind.schema';

// The public directory card. Never includes papers, notes or chunks.
export const clubCardResponseSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  name: z.string(),
  kind: workspaceKindSchema,
  description: z.string(),
  subtopics: z.array(z.string()), // names
  city: z.string().nullable(), // null = online only
  cadence: z.string(),
  joinPolicy: joinPolicySchema,
  memberCount: z.number().int(),
  ratingCount: z.number().int(),
  ratingAverage: z.number().nullable(),
  // Bayesian score: v/(v+m)·R + m/(v+m)·C
  score: z.number(),
});
export type ClubCardResponse = z.infer<typeof clubCardResponseSchema>;
