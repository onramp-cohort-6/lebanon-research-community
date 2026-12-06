import { z } from 'zod';

export const postCategorySchema = z.enum([
  'ANNOUNCEMENT',
  'CALL_FOR_PAPERS',
  'EVENT',
  'OPENING', // lab and job openings
  'ACHIEVEMENT',
  'DISCUSSION',
]);
export type PostCategory = z.infer<typeof postCategorySchema>;
