import { z } from 'zod';

// PUBLIC: anyone signed in. WORKSPACE: the members of one club or lab only,
// and never shareable outside it.
export const postVisibilitySchema = z.enum(['PUBLIC', 'WORKSPACE']);
export type PostVisibility = z.infer<typeof postVisibilitySchema>;
