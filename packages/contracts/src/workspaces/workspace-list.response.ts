import { z } from 'zod';
import { workspaceSummaryResponseSchema } from './workspace-summary.response';

// GET /workspaces/mine
export const workspaceListResponseSchema = z.object({
  workspaces: z.array(workspaceSummaryResponseSchema),
});
export type WorkspaceListResponse = z.infer<typeof workspaceListResponseSchema>;
