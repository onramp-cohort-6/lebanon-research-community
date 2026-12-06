import { z } from 'zod';
import { collectionResponseSchema } from './collection.response';

// GET /me/collections
export const collectionListResponseSchema = z.object({
  collections: z.array(collectionResponseSchema),
});
export type CollectionListResponse = z.infer<
  typeof collectionListResponseSchema
>;
