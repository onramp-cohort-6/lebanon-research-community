import { z } from 'zod';

// PUT /me/collections/:id/order: every paper of the list once, in the new order
export const collectionOrderRequestSchema = z.object({
  paperIds: z.array(z.uuid()).max(500),
});
export type CollectionOrderRequest = z.infer<
  typeof collectionOrderRequestSchema
>;
