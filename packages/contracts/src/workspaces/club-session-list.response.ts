import { z } from 'zod';
import { clubSessionResponseSchema } from './club-session.response';

// GET /me/sessions and GET /workspaces/:id/sessions: upcoming, soonest first
export const clubSessionListResponseSchema = z.object({
  sessions: z.array(clubSessionResponseSchema),
});
export type ClubSessionListResponse = z.infer<
  typeof clubSessionListResponseSchema
>;
