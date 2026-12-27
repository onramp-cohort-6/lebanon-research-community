import { z } from 'zod';

// Query for GET /papers: the papers browser and the search page.
// `q` looks for its words in the title, the authors and the abstract, and
// forgives a typo.
// Paged by `cursor`: none for the first page, then the `nextCursor` of the
// page before, with the same filters.
export const paperFeedRequestSchema = z.object({
  // Without one: the best match first when searching, else the newest
  sort: z.enum(['new', 'cited']).optional(),
  topic: z.string().trim().min(1).max(80).optional(), // slug
  q: z
    .string()
    .trim()
    .max(200)
    .refine((q) => !q.includes('\0'), 'Remove the invalid character') // Postgres text cannot hold it
    .optional(),
  // "true" to also find papers by meaning: for a finished search, not while
  // typing (it can cost an AI call). Best-match order only; leave it out with
  // quotes or a -word, which ask for exact words
  meaning: z.stringbool().optional(),
  cursor: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,200}$/)
    .optional(),
});
export type PaperFeedRequest = z.input<typeof paperFeedRequestSchema>;
export type PaperFeedQuery = z.output<typeof paperFeedRequestSchema>;
