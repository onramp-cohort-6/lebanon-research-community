import { z } from 'zod';
import { organizationUserSchema } from './organization-list.response';

// GET and PUT /organizations/:id/admins: the admins of the whole institution
// (unit admins are not listed), oldest first
export const organizationAdminListResponseSchema = z.object({
  admins: z.array(organizationUserSchema),
});
export type OrganizationAdminListResponse = z.infer<
  typeof organizationAdminListResponseSchema
>;
