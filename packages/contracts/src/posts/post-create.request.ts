import { z } from 'zod';
import { postCategorySchema } from './post-category.schema';
import { postVisibilitySchema } from './post-visibility.schema';

// POST /posts
export const postCreateRequestSchema = z
  .object({
    category: postCategorySchema,
    body: z.string().trim().min(1, 'Write something first').max(3000),
    visibility: postVisibilitySchema,
    workspaceSlug: z.string().optional(), // required when WORKSPACE
    organizationId: z.uuid().optional(), // post as an organization you administer
    attachment: z
      .discriminatedUnion('type', [
        z.object({ type: z.literal('PAPER'), paperId: z.uuid() }),
        z.object({ type: z.literal('SESSION'), sessionId: z.uuid() }),
        z.object({ type: z.literal('ACHIEVEMENT'), achievementId: z.uuid() }),
      ])
      .optional(),
  })
  .refine((p) => p.visibility === 'PUBLIC' || !!p.workspaceSlug, {
    path: ['workspaceSlug'],
    message: 'Choose the club or lab that can see this post',
  });
export type PostCreateRequest = z.infer<typeof postCreateRequestSchema>;
