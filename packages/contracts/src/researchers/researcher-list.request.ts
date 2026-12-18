import { z } from 'zod';

// Query for GET /researchers (the community directory and the search page's
// People tab). Every filter is optional and they combine with AND. Paged by
// `cursor`: none for the first page, then the `nextCursor` of the page before.
// The field filter comes with research interests (task-25).
export const researcherListRequestSchema = z.object({
  // Every word must appear in the name or the primary institution's short name
  q: z.string().trim().max(100).optional(),
  // The city as the researcher wrote it, any case
  city: z.string().trim().max(80).optional(),
  location: z.enum(['LEBANON', 'ABROAD']).optional(),
  // Anyone with an affiliation there, primary or not
  organizationId: z.uuid().optional(),
  // "true" for only people with at least one verified achievement
  verifiedOnly: z.stringbool().optional(),
  cursor: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,800}$/)
    .optional(),
});
export type ResearcherListRequest = z.input<typeof researcherListRequestSchema>;
export type ResearcherListQuery = z.output<typeof researcherListRequestSchema>;
