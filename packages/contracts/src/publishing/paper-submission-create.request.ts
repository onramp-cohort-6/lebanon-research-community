import { z } from 'zod';

// POST /paper-submissions: "this is my paper". A DOI, an arXiv ID or a link to
// either; the API tells which.
export const paperSubmissionCreateRequestSchema = z.object({
  identifier: z.string().trim().min(4, 'Enter a DOI or arXiv ID').max(300),
});
export type PaperSubmissionCreateRequest = z.infer<
  typeof paperSubmissionCreateRequestSchema
>;
