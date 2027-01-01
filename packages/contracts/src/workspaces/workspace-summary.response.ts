import { z } from 'zod';
import { membershipRoleSchema } from './membership-role.schema';
import { workspaceKindSchema } from './workspace-kind.schema';

// One entry of the caller's workspace switcher
export const workspaceSummaryResponseSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  name: z.string(),
  kind: workspaceKindSchema,
  role: membershipRoleSchema,
  // By their role and the club's setting (task-117)
  canAddPapers: z.boolean(),
});
export type WorkspaceSummaryResponse = z.infer<
  typeof workspaceSummaryResponseSchema
>;
