import { z } from 'zod';
import { workspacePaperResponseSchema } from './workspace-paper.response';

// GET /workspaces/:id/papers and GET /me/reading
export const workspacePaperListResponseSchema = z.object({
  papers: z.array(workspacePaperResponseSchema),
  total: z.number().int(),
});
export type WorkspacePaperListResponse = z.infer<
  typeof workspacePaperListResponseSchema
>;
