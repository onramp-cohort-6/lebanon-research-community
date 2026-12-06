import { z } from 'zod';

// PUT /papers/:id/collections: the full set of collections holding the paper.
// An empty list unsaves it.
export const paperSaveRequestSchema = z.object({
  collectionIds: z.array(z.uuid()).max(50),
});
export type PaperSaveRequest = z.infer<typeof paperSaveRequestSchema>;
