import { z } from 'zod';
import { postCategorySchema } from './post-category.schema';

const content = {
  category: postCategorySchema,
  body: z
    .string()
    .trim()
    .min(1, 'Write something first')
    .max(3000)
    .refine((body) => !body.includes('\0'), 'Remove the invalid character'), // Postgres text cannot hold it
};

// POST /posts. Strict: a public post that names a club is refused, never
// published to everyone with the club quietly dropped.
export const postCreateRequestSchema = z.discriminatedUnion('visibility', [
  z.strictObject({
    visibility: z.literal('PUBLIC'),
    ...content,
    // Post as this institution, which the caller must administer
    organizationId: z.uuid().optional(),
  }),
  z.strictObject({
    visibility: z.literal('WORKSPACE'),
    ...content,
    workspaceId: z.uuid(), // the club or lab whose members can see it
  }),
]);
export type PostCreateRequest = z.infer<typeof postCreateRequestSchema>;
