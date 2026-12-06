import { z } from 'zod';

// Query for GET /researchers
export const researcherListRequestSchema = z.object({
  q: z.string().trim().max(100).optional(),
  field: z.string().optional(),
  location: z.enum(['LEBANON', 'ABROAD']).optional(),
  verifiedOnly: z.coerce.boolean().optional(),
});
export type ResearcherListRequest = z.infer<typeof researcherListRequestSchema>;
