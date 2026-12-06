import { z } from 'zod';

// Kinds of public institution. Faculties and departments are units, not kinds.
export const organizationKindSchema = z.enum([
  'UNIVERSITY',
  'COMPANY',
  'RESEARCH_CENTRE',
  'NGO',
  'GOVERNMENT',
]);
export type OrganizationKind = z.infer<typeof organizationKindSchema>;

// Parts of an organization; they nest (faculty > department)
export const organizationUnitKindSchema = z.enum([
  'FACULTY',
  'SCHOOL',
  'DEPARTMENT',
  'DIVISION',
  'CENTRE',
  'OTHER',
]);
export type OrganizationUnitKind = z.infer<typeof organizationUnitKindSchema>;
