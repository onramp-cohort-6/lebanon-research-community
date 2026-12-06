import { z } from 'zod';

// POST /ai/post-tags: runs while the author types (debounced)
export const postTagSuggestionRequestSchema = z.object({
  body: z.string().trim().min(20).max(3000),
});
export type PostTagSuggestionRequest = z.infer<
  typeof postTagSuggestionRequestSchema
>;
