import { z } from 'zod';
import { subtopicSlugSchema } from '../catalog/subtopic-slug.schema';

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || undefined)
    .optional();

// Body for PATCH /me: the first-visit form, and later profile edits.
// An organizationId adds or replaces the primary affiliation; null removes it;
// left out, it is kept.
export const meUpdateRequestSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Enter your full name')
      .max(100, 'Keep it under 100 characters'),
    headline: optionalText(140),
    city: optionalText(80),
    isAbroad: z.boolean().default(false),
    organizationId: z.uuid().nullable().optional(),
    title: optionalText(100),
    // Replaces the whole set; left out, the interests stay as they are
    interests: z
      .array(subtopicSlugSchema)
      .max(10, 'Choose at most 10 interests')
      .optional(),
  })
  .refine((b) => !b.title || b.organizationId, {
    message: 'Choose an institution for this title',
    path: ['title'],
  });
export type MeUpdateRequest = z.input<typeof meUpdateRequestSchema>;
export type MeUpdateBody = z.output<typeof meUpdateRequestSchema>;
