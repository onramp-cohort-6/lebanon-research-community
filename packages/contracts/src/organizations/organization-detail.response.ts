import { z } from 'zod';
import {
  organizationListItemSchema,
  organizationRefSchema,
  organizationUserSchema,
} from './organization-list.response';
import { organizationUnitKindSchema } from './organization-kind.schema';
import { dateSchema } from '../common';

export const organizationUnitSchema = z.object({
  id: z.uuid(),
  parentId: z.uuid().nullable(),
  kind: organizationUnitKindSchema,
  name: z.string(),
  shortName: z.string().nullable(),
  depth: z.number().int(),
});
export type OrganizationUnit = z.infer<typeof organizationUnitSchema>;

export const organizationAdminSchema = organizationUserSchema.extend({
  unit: z.object({ id: z.uuid(), name: z.string() }).nullable(), // null = whole organization
});
export type OrganizationAdmin = z.infer<typeof organizationAdminSchema>;

// Response from GET /organizations/:id (platform admins only)
export const organizationDetailResponseSchema =
  organizationListItemSchema.extend({
    description: z.string().nullable(),
    updatedAt: dateSchema,
    approvedAt: dateSchema.nullable(),
    approvedBy: organizationUserSchema.nullable(),
    children: z.array(organizationRefSchema), // organizations linked under it
    units: z.array(organizationUnitSchema), // flat list; parentId builds the tree
    admins: z.array(organizationAdminSchema),
  });
export type OrganizationDetailResponse = z.infer<
  typeof organizationDetailResponseSchema
>;
