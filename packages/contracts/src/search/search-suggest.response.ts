import { z } from 'zod';
import { institutionSummarySchema } from '../researchers/institution-summary.schema';

// GET /search/suggest: the few best matches of each kind, best first
export const searchSuggestResponseSchema = z.object({
  papers: z.array(
    z.object({
      id: z.uuid(),
      title: z.string(),
      firstAuthor: z.string().nullable(),
      year: z.number().int().nullable(),
    }),
  ),
  people: z.array(
    z.object({ id: z.uuid(), name: z.string(), headline: z.string() }),
  ),
  clubs: z.array(
    z.object({ id: z.uuid(), slug: z.string(), name: z.string() }),
  ),
  institutions: z.array(institutionSummarySchema),
});
export type SearchSuggestResponse = z.infer<typeof searchSuggestResponseSchema>;
