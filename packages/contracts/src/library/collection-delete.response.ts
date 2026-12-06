import { z } from 'zod';

// DELETE /me/collections/:id
export const collectionDeleteResponseSchema = z.object({
  deleted: z.literal(true),
});
export type CollectionDeleteResponse = z.infer<
  typeof collectionDeleteResponseSchema
>;
