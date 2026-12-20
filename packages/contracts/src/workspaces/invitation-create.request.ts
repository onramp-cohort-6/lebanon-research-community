import { z } from 'zod';
import { membershipRoleSchema } from './membership-role.schema';

// POST /workspaces/:id/invitations (admins only): someone who has an account,
// or an email address. Inviting the same one again replaces the open
// invitation, so only the newest link works.
export const invitationCreateRequestSchema = z.discriminatedUnion('by', [
  z.object({
    by: z.literal('USER'),
    userId: z.uuid('Pick a person'),
    role: membershipRoleSchema,
  }),
  z.object({
    by: z.literal('EMAIL'),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .pipe(z.email('Enter an email address')),
    role: membershipRoleSchema,
  }),
]);
export type InvitationCreateRequest = z.infer<
  typeof invitationCreateRequestSchema
>;
