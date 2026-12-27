import { z } from 'zod';

export const postReactionTypeSchema = z.enum(['LIKE', 'CONGRATULATE']);
export type PostReactionType = z.infer<typeof postReactionTypeSchema>;
