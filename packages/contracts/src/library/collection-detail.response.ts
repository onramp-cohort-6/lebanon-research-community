import { z } from 'zod';
import { paperCardResponseSchema } from '../catalog/paper-card.response';
import { collectionResponseSchema } from './collection.response';

// GET /me/collections/:id
export const collectionDetailResponseSchema = collectionResponseSchema.extend({
  papers: z.array(paperCardResponseSchema),
});
export type CollectionDetailResponse = z.infer<
  typeof collectionDetailResponseSchema
>;
