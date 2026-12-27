import { z } from 'zod';

// Query for GET /institutions: every listed institution by name, or with `q`
// up to 20 that match it, the best first (a typo is forgiven)
export const institutionListRequestSchema = z.object({
  q: z.string().trim().max(100).optional(),
});
export type InstitutionListRequest = z.infer<
  typeof institutionListRequestSchema
>;
