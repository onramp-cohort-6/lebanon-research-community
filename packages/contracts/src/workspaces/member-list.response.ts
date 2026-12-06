import { z } from 'zod';
import { dateSchema } from '../common';
import { membershipRoleSchema } from './membership-role.schema';

const memberUserSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  headline: z.string(),
});

// GET /workspaces/:id/members (join requests only for admins)
export const memberListResponseSchema = z.object({
  members: z.array(
    z.object({
      user: memberUserSchema,
      role: membershipRoleSchema,
      joinedAt: dateSchema,
    }),
  ),
  joinRequests: z.array(
    z.object({
      id: z.uuid(),
      user: memberUserSchema,
      message: z.string().nullable(),
      verifiedAchievementCount: z.number().int(),
      mutualConnectionCount: z.number().int(),
      createdAt: dateSchema,
    }),
  ),
});
export type MemberListResponse = z.infer<typeof memberListResponseSchema>;
