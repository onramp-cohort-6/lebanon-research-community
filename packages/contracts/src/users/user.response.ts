import { z } from 'zod';
import { subtopicSchema } from '../catalog/subtopic.schema';

// The signed-in user's primary affiliation, shown under their name
export const userAffiliationSchema = z.object({
  organizationId: z.uuid(),
  organizationName: z.string(),
  organizationShortName: z.string(),
  unitName: z.string().nullable(),
  title: z.string().nullable(),
});
export type UserAffiliation = z.infer<typeof userAffiliationSchema>;

// Response from GET /auth/me, POST /auth/magic-link/verify and PATCH /me.
// Roles are not global: workspace roles live on memberships and institution
// rights on OrganizationAdmin rows. isPlatformAdmin is for platform moderation.
export const userResponseSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  name: z.string(),
  isConfirmed: z.boolean(),
  isPlatformAdmin: z.boolean(),
  onboarded: z.boolean(), // false until the first-visit form is saved
  avatarUrl: z.string().nullable(), // relative to the API, see FileResponse.url
  primaryAffiliation: userAffiliationSchema.nullable(),
  interests: z.array(subtopicSchema), // research interests, in topic order
});
export type UserResponse = z.infer<typeof userResponseSchema>;
