import { z } from 'zod';

export const paperSaveResponseSchema = z.object({
  collectionIds: z.array(z.uuid()),
});
export type PaperSaveResponse = z.infer<typeof paperSaveResponseSchema>;
