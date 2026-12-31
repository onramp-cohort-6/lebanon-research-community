import { z } from 'zod';
import { dateSchema } from '../common';
import { postCategorySchema } from './post-category.schema';
import { postReactionTypeSchema } from './post-reaction-type.schema';
import { postVisibilitySchema } from './post-visibility.schema';

// A person, or an institution when one of its admins posts as it
export const postAuthorSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('USER'),
    id: z.uuid(),
    name: z.string(),
    headline: z.string(),
  }),
  z.object({
    kind: z.literal('ORGANIZATION'),
    id: z.uuid(),
    name: z.string(),
    shortName: z.string(),
  }),
]);
export type PostAuthor = z.infer<typeof postAuthorSchema>;

// POST /posts and GET /posts/:id
export const postResponseSchema = z.object({
  id: z.uuid(),
  author: postAuthorSchema,
  category: postCategorySchema,
  visibility: postVisibilitySchema,
  // The club or lab of a WORKSPACE post, null on a public one
  workspace: z
    .object({ id: z.uuid(), slug: z.string(), name: z.string() })
    .nullable(),
  body: z.string(),
  createdAt: dateSchema,
  reactions: z.object({
    like: z.number().int(),
    congratulate: z.number().int(),
  }),
  viewerReaction: postReactionTypeSchema.nullable(),
  commentCount: z.number().int(), // replies included
  viewerHasSaved: z.boolean(),
  viewerCanDelete: z.boolean(),
});
export type PostResponse = z.infer<typeof postResponseSchema>;
