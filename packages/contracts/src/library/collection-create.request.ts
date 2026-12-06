import { z } from 'zod';

// POST /me/collections
export const collectionCreateRequestSchema = z.object({
  name: z.string().trim().min(1, 'Name your collection').max(60),
  description: z.string().trim().max(200).optional(),
});
export type CollectionCreateRequest = z.infer<
  typeof collectionCreateRequestSchema
>;
