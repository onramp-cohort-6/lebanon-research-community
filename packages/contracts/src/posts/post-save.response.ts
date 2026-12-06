import { z } from 'zod';

// PUT /posts/:id/save and DELETE /posts/:id/save
export const postSaveResponseSchema = z.object({ saved: z.boolean() });
export type PostSaveResponse = z.infer<typeof postSaveResponseSchema>;
