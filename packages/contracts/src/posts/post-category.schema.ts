import { z } from 'zod';

export const postCategorySchema = z.enum([
  'ANNOUNCEMENT',
  'CALL_FOR_PAPERS',
  'EVENT', // an event or a session
  'OPENING', // a lab or job opening
  'ACHIEVEMENT',
  'DISCUSSION',
]);
export type PostCategory = z.infer<typeof postCategorySchema>;
