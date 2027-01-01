import { z } from 'zod';
import { subtopicSlugSchema } from '../catalog/subtopic-slug.schema';
import { joinPolicySchema } from './join-policy.schema';
import { paperAddPolicySchema } from './paper-add-policy.schema';

// POST /clubs. The creator becomes the club's ADMIN; the slug comes from the
// name.
export const clubCreateRequestSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(120),
  description: z.string().trim().max(2000).default(''),
  cadence: z.string().trim().max(80).default(''), // "Weekly", "Every other Thursday"
  city: z
    .string()
    .trim()
    .max(80)
    .transform((v) => v || null)
    .nullable()
    .default(null), // null = online only
  joinPolicy: joinPolicySchema.default('APPROVAL_REQUIRED'),
  paperAddPolicy: paperAddPolicySchema.default('MODERATORS'),
  subtopics: z
    .array(subtopicSlugSchema)
    .max(5, 'Choose at most 5 topics')
    .default([]),
});
export type ClubCreateRequest = z.input<typeof clubCreateRequestSchema>;
// After parsing: the defaults filled in, a blank city as null
export type ClubCreateBody = z.output<typeof clubCreateRequestSchema>;
