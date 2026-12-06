import { z } from 'zod';

export const membershipRoleSchema = z.enum(['ADMIN', 'MODERATOR', 'MEMBER']);
export type MembershipRole = z.infer<typeof membershipRoleSchema>;
