import { z } from 'zod';
import { subtopicSlugSchema } from '../catalog/subtopic-slug.schema';

// Query for GET /researchers (the community directory and the search page's
// People tab). Every filter is optional and they combine with AND. Paged by
// `cursor`: none for the first page, then the `nextCursor` of the page before.
export const researcherListRequestSchema = z.object({
  // Every word must appear in the name, the headline or the primary
  // institution's name; a typo is forgiven
  q: z.string().trim().max(200).optional(),
  // The city as the researcher wrote it, any case
  city: z.string().trim().max(80).optional(),
  location: z.enum(['LEBANON', 'ABROAD']).optional(),
  // Anyone with an affiliation there, primary or not
  organizationId: z.uuid().optional(),
  // People with this research interest
  subtopic: subtopicSlugSchema.optional(),
  // "true" for only people with at least one verified achievement
  verifiedOnly: z.stringbool().optional(),
  cursor: z
    .string()
    // A 100-character name can take 6 bytes a character in JSON (\u0001):
    // with the id that is about 860 characters of base64url
    .regex(/^[A-Za-z0-9_-]{1,1200}$/)
    .optional(),
});
export type ResearcherListRequest = z.input<typeof researcherListRequestSchema>;
export type ResearcherListQuery = z.output<typeof researcherListRequestSchema>;
