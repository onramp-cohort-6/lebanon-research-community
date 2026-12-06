import { z } from 'zod';
import { postCategorySchema } from '../posts/post-category.schema';

export const postTagSuggestionResponseSchema = z.object({
  category: postCategorySchema,
  topics: z.array(z.string()), // topic slugs
});
export type PostTagSuggestionResponse = z.infer<
  typeof postTagSuggestionResponseSchema
>;
