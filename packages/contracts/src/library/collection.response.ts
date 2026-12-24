import { z } from 'zod';
import { dateSchema } from '../common';

// A reading list of the caller's own (user-scoped, not in a workspace)
export const collectionResponseSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  isDefault: z.boolean(), // the built-in "Reading list"
  paperCount: z.number().int(),
  // Up to three papers for the stacked cover preview
  preview: z.array(z.object({ id: z.uuid(), title: z.string() })),
  updatedAt: dateSchema,
});
export type CollectionResponse = z.infer<typeof collectionResponseSchema>;
