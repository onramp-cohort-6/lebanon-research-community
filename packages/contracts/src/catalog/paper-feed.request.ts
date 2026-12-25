import { z } from 'zod';

// Query for GET /papers: the papers browser and the post composer's picker.
// `q` looks for its words in the title and abstract, as a library search does.
// Paged by `cursor`: none for the first page, then the `nextCursor` of the
// page before, with the same filters.
export const paperFeedRequestSchema = z.object({
  // Without one: the best match first when searching, else the newest
  sort: z.enum(['new', 'discussed', 'cited']).optional(),
  topic: z.string().trim().min(1).max(80).optional(), // slug
  q: z
    .string()
    .trim()
    .max(200)
    .refine((q) => !q.includes('\0'), 'Remove the invalid character') // Postgres text cannot hold it
    .optional(),
  cursor: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,200}$/)
    .optional(),
});
export type PaperFeedRequest = z.input<typeof paperFeedRequestSchema>;
