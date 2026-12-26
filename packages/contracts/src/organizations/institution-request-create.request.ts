import { z } from 'zod';
import { organizationKindSchema } from './organization-kind.schema';

// One line of text: spaces collapse, so two names cannot differ only by them.
// No control characters: Postgres refuses NUL
const line = () =>
  z
    .string()
    .overwrite((s) => s.replace(/\s+/g, ' ').trim())
    .regex(/^\P{Cc}*$/u, 'Remove the hidden characters');

// Body of POST /institutions/requests: ask for an institution to be listed
export const institutionRequestCreateRequestSchema = z.object({
  name: line()
    .min(3, 'Enter the full name (at least 3 characters)')
    .max(200, 'The name is too long (200 characters at most)'),
  shortName: line()
    .min(2, 'Enter a short name (at least 2 characters)')
    .max(20, 'The short name is too long (20 characters at most)'),
  kind: organizationKindSchema,
  city: line()
    .max(100, 'The city is too long (100 characters at most)')
    .optional(),
  // http(s) only: the console shows it as a link
  website: z
    .url({
      protocol: /^https?$/,
      error: 'Enter a web address that starts with https://',
    })
    .regex(/^\P{Cc}*$/u, 'Remove the hidden characters')
    .max(300, 'The web address is too long (300 characters at most)')
    .optional(),
});
export type InstitutionRequestCreateRequest = z.infer<
  typeof institutionRequestCreateRequestSchema
>;
