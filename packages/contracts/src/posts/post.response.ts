import { z } from 'zod';
import { dateSchema } from '../common';
import { achievementStatusSchema } from '../achievements/achievement-status.schema';
import { achievementTypeSchema } from '../achievements/achievement-type.schema';
import { paperCardResponseSchema } from '../catalog/paper-card.response';
import { postCategorySchema } from './post-category.schema';
import { postReactionTypeSchema } from './post-reaction-type.schema';
import { postVisibilitySchema } from './post-visibility.schema';

// A person, or an organization when one of its admins posts on its behalf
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

// At most one attachment. Public posts may only attach public papers.
export const postAttachmentSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('PAPER'), paper: paperCardResponseSchema }),
  z.object({
    type: z.literal('SESSION'),
    session: z.object({
      id: z.uuid(),
      title: z.string(),
      startsAt: dateSchema,
      location: z.string().nullable(), // null = online only
      workspace: z.object({ slug: z.string(), name: z.string() }),
    }),
  }),
  z.object({
    type: z.literal('ACHIEVEMENT'),
    achievement: z.object({
      id: z.uuid(),
      type: achievementTypeSchema,
      title: z.string(),
      year: z.number().int(),
      status: achievementStatusSchema,
      institution: z.string().nullable(), // short name of the verifier
    }),
  }),
]);
export type PostAttachment = z.infer<typeof postAttachmentSchema>;

export const postResponseSchema = z.object({
  id: z.uuid(),
  author: postAuthorSchema,
  category: postCategorySchema,
  visibility: postVisibilitySchema,
  workspace: z.object({ slug: z.string(), name: z.string() }).nullable(), // set when WORKSPACE
  body: z.string(),
  attachment: postAttachmentSchema.nullable(),
  reactions: z.object({
    like: z.number().int(),
    congratulate: z.number().int(),
  }),
  viewerReaction: postReactionTypeSchema.nullable(),
  commentCount: z.number().int(),
  viewerHasSaved: z.boolean(),
  createdAt: dateSchema,
});
export type PostResponse = z.infer<typeof postResponseSchema>;
