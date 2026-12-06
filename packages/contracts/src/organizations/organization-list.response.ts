import { z } from 'zod';
import { organizationStatusSchema } from './organization-status.schema';
import { organizationKindSchema } from './organization-kind.schema';
import { dateSchema } from '../common';

export const organizationUserSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  name: z.string(),
});

export const organizationRefSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  shortName: z.string(),
});

// One row of the platform admin's institution list
export const organizationListItemSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  shortName: z.string(),
  kind: organizationKindSchema,
  status: organizationStatusSchema,
  website: z.string().nullable(),
  city: z.string().nullable(),
  createdAt: dateSchema,
  requestedBy: organizationUserSchema.nullable(), // null for seeded institutions
  parent: organizationRefSchema.nullable(),
  counts: z.object({
    affiliations: z.number().int(),
    admins: z.number().int(),
    units: z.number().int(),
  }),
});
export type OrganizationListItem = z.infer<typeof organizationListItemSchema>;

// Response from GET /organizations (platform admins only)
export const organizationListResponseSchema = z.object({
  organizations: z.array(organizationListItemSchema),
  total: z.number().int(),
});
export type OrganizationListResponse = z.infer<
  typeof organizationListResponseSchema
>;
