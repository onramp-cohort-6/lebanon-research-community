import { z } from 'zod';
import { organizationStatusSchema } from './organization-status.schema';

// Response from POST /institutions/requests
export const institutionRequestResponseSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  shortName: z.string(),
  status: organizationStatusSchema,
});
export type InstitutionRequestResponse = z.infer<
  typeof institutionRequestResponseSchema
>;
