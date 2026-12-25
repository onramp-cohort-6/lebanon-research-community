import { z } from 'zod';
import { organizationKindSchema } from './organization-kind.schema';

// Body of POST /institutions/requests: ask for an institution to be listed
export const institutionRequestCreateRequestSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, 'Enter the full name (at least 3 characters)')
    .max(200, 'The name is too long (200 characters at most)'),
  shortName: z
    .string()
    .trim()
    .min(2, 'Enter a short name (at least 2 characters)')
    .max(20, 'The short name is too long (20 characters at most)'),
  kind: organizationKindSchema,
  city: z
    .string()
    .trim()
    .max(100, 'The city is too long (100 characters at most)')
    .optional(),
  // http(s) only: the console shows it as a link
  website: z
    .url({
      protocol: /^https?$/,
      error: 'Enter a web address that starts with https://',
    })
    .max(300, 'The web address is too long (300 characters at most)')
    .optional(),
});
export type InstitutionRequestCreateRequest = z.infer<
  typeof institutionRequestCreateRequestSchema
>;
