import { z } from 'zod';

// Body for PUT /me/avatar: a READY file uploaded with purpose AVATAR
export const avatarSetRequestSchema = z.object({
  fileId: z.uuid(),
});
export type AvatarSetRequest = z.infer<typeof avatarSetRequestSchema>;
