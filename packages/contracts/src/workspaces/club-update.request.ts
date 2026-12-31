import { z } from 'zod';
import { clubCreateRequestSchema } from './club-create.request';

const {
  name,
  description,
  cadence,
  city,
  joinPolicy,
  paperAddPolicy,
  subtopics,
} = clubCreateRequestSchema.shape;

// PATCH /workspaces/:id, for the club's admins (task-49): only the settings
// that change, each with the same limits as at creation. The defaults are
// removed, or a field left out would be reset. The slug is not a setting: a
// renamed club keeps its address. `subtopics` replaces the whole set of tags.
export const clubUpdateRequestSchema = z
  .object({
    name: name.optional(),
    description: description.removeDefault().optional(),
    cadence: cadence.removeDefault().optional(),
    city: city.removeDefault().optional(), // null or blank = online only
    joinPolicy: joinPolicy.removeDefault().optional(),
    paperAddPolicy: paperAddPolicy.removeDefault().optional(),
    subtopics: subtopics.removeDefault().optional(),
  })
  .refine((body) => Object.values(body).some((v) => v !== undefined), {
    message: 'Change at least one setting',
  });
export type ClubUpdateRequest = z.input<typeof clubUpdateRequestSchema>;
// After parsing: trimmed, a blank city as null
export type ClubUpdateBody = z.output<typeof clubUpdateRequestSchema>;
