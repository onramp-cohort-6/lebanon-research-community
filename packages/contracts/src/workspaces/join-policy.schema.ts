import { z } from 'zod';

export const joinPolicySchema = z.enum([
  'OPEN',
  'APPROVAL_REQUIRED',
  'INVITE_ONLY',
]);
export type JoinPolicy = z.infer<typeof joinPolicySchema>;
