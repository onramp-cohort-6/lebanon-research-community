import { z } from 'zod';

// A public institution (university, lab host, company). Not a tenant.
export const institutionSummarySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  shortName: z.string(),
});
export type InstitutionSummary = z.infer<typeof institutionSummarySchema>;
