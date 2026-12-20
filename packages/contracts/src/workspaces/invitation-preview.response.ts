import { z } from 'zod';
import { dateSchema } from '../common';
import { membershipRoleSchema } from './membership-role.schema';
import { workspaceKindSchema } from './workspace-kind.schema';

// POST /invitations/preview: what the invited person is asked to accept
export const invitationPreviewResponseSchema = z.object({
  workspace: z.object({
    slug: z.string(),
    name: z.string(),
    kind: workspaceKindSchema,
  }),
  role: membershipRoleSchema,
  invitedBy: z.string().nullable(), // a name; null once that account is deleted
  expiresAt: dateSchema,
});
export type InvitationPreviewResponse = z.infer<
  typeof invitationPreviewResponseSchema
>;
