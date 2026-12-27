import { z } from 'zod';

// Query for GET /search/suggest: what the header shows while someone types.
// By keyword only, so typing never costs an AI call.
export const searchSuggestRequestSchema = z.object({
  q: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .refine((q) => !q.includes('\0'), 'Remove the invalid character'), // Postgres text cannot hold it
});
export type SearchSuggestRequest = z.infer<typeof searchSuggestRequestSchema>;
