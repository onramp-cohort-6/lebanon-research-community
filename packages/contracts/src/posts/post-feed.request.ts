import { z } from 'zod';
import { postCategorySchema } from './post-category.schema';
import { postVisibilitySchema } from './post-visibility.schema';

// Query for GET /posts. Every filter is optional and they combine with AND;
// none of them shows a club's post to someone outside the club. Paged by
// `cursor`: none for the first page, then the `nextCursor` of the page before,
// with the same filters.
export const postFeedRequestSchema = z.object({
  category: postCategorySchema.optional(),
  visibility: postVisibilitySchema.optional(),
  workspaceId: z.uuid().optional(), // one club or lab
  // Posts by the institution itself, or by anyone who lists it as an
  // affiliation on their profile. Affiliations are self-declared, not
  // verified: this is a filter, not proof of membership.
  organizationId: z.uuid().optional(),
  authorId: z.uuid().optional(), // posts by one person
  since: z.enum(['day', 'week', 'month']).optional(), // the last 1, 7 or 30 days
  cursor: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,200}$/)
    .optional(),
});
export type PostFeedRequest = z.input<typeof postFeedRequestSchema>;
