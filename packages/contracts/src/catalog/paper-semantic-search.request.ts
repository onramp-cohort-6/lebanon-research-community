import { z } from 'zod';

// POST /papers/semantic-search: describe what you need in plain words.
// Embeds the query and ranks public papers by meaning, not keywords.
export const paperSemanticSearchRequestSchema = z.object({
  query: z.string().trim().min(3, 'Describe what you are looking for').max(300),
});
export type PaperSemanticSearchRequest = z.infer<
  typeof paperSemanticSearchRequestSchema
>;
