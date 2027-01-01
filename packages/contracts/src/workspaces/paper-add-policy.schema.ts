import { z } from 'zod';

// Who adds papers to the club's library (task-117): its moderators and admins,
// or every member. Removing one stays with moderators and admins either way.
export const paperAddPolicySchema = z.enum(['MODERATORS', 'MEMBERS']);
export type PaperAddPolicy = z.infer<typeof paperAddPolicySchema>;
