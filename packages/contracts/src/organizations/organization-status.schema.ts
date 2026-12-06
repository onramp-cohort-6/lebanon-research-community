import { z } from 'zod';

// PENDING is a request to add the institution; a platform admin decides
export const organizationStatusSchema = z.enum([
  'PENDING',
  'ACTIVE',
  'REJECTED',
  'SUSPENDED',
]);
export type OrganizationStatus = z.infer<typeof organizationStatusSchema>;
