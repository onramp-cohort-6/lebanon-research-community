import {
  workspaceKindSchema,
  type MembershipRole,
  type WorkspaceSummaryResponse,
} from '@repo/contracts';
import type { Prisma } from '@repo/db';
import { canAddPapers } from './club-rules';

/** The columns toSummary needs. */
export const summarySelect = {
  id: true,
  slug: true,
  name: true,
  kind: true,
  paperAddPolicy: true,
} satisfies Prisma.WorkspaceSelect;

/** One entry of the caller's workspace switcher, with what their role allows. */
export function toSummary(
  {
    paperAddPolicy,
    ...workspace
  }: Prisma.WorkspaceGetPayload<{ select: typeof summarySelect }>,
  role: MembershipRole,
): WorkspaceSummaryResponse {
  return {
    ...workspace,
    kind: workspaceKindSchema.parse(workspace.kind),
    role,
    canAddPapers: canAddPapers(role, paperAddPolicy),
  };
}
