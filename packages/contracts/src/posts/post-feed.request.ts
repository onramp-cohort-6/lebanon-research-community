import { z } from 'zod';
import { postCategorySchema } from './post-category.schema';
import { postVisibilitySchema } from './post-visibility.schema';

// Query for GET /posts. Results only include public posts and posts from
// workspaces the caller belongs to.
export const postFeedRequestSchema = z.object({
  sort: z.enum(['latest', 'top']).default('latest'),
  category: postCategorySchema.optional(),
  visibility: postVisibilitySchema.optional(),
  workspace: z.string().optional(), // workspace slug
  institution: z.string().optional(), // short name, e.g. "AUB"
  authorId: z.uuid().optional(),
  paperId: z.uuid().optional(), // posts attaching this paper
  since: z.enum(['day', 'week', 'month']).optional(),
  q: z.string().trim().max(200).optional(),
  cursor: z.string().optional(),
});
export type PostFeedRequest = z.input<typeof postFeedRequestSchema>;
