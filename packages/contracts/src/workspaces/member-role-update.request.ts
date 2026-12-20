import { z } from 'zod';
import { membershipRoleSchema } from './membership-role.schema';

// PATCH /workspaces/:id/members/:userId (admins only)
export const memberRoleUpdateRequestSchema = z.object({
  role: membershipRoleSchema,
});
export type MemberRoleUpdateRequest = z.infer<
  typeof memberRoleUpdateRequestSchema
>;
