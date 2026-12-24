import { z } from 'zod';
import { collectionPaperSchema } from './collection-paper.schema';
import { collectionResponseSchema } from './collection.response';

// GET /me/collections/:id and PUT /me/collections/:id/order
export const collectionDetailResponseSchema = collectionResponseSchema.extend({
  papers: z.array(collectionPaperSchema), // in the list's order
});
export type CollectionDetailResponse = z.infer<
  typeof collectionDetailResponseSchema
>;
