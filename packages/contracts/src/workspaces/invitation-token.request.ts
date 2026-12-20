import { z } from 'zod';

// POST /invitations/preview and POST /invitations/accept. The token travels in
// the body, so it is never part of a logged URL.
export const invitationTokenRequestSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/, 'This invitation link is broken.'),
});
export type InvitationTokenRequest = z.infer<
  typeof invitationTokenRequestSchema
>;
