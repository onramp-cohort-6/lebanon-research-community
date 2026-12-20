import { z } from 'zod';
import { dateSchema } from '../common';
import { membershipRoleSchema } from './membership-role.schema';

// GET /workspaces/:id/invitations (admins only): the open ones, newest first.
// Exactly one of `user` and `email` is set, as the admin sent it.
export const invitationListResponseSchema = z.object({
  invitations: z.array(
    z.object({
      id: z.uuid(),
      user: z.object({ id: z.uuid(), name: z.string() }).nullable(),
      email: z.string().nullable(),
      role: membershipRoleSchema,
      expiresAt: dateSchema,
      createdAt: dateSchema,
    }),
  ),
});
export type InvitationListResponse = z.infer<
  typeof invitationListResponseSchema
>;
