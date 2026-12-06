import { z } from 'zod';
import { dateSchema } from '../common';

// GET /workspaces/:id/sessions/:sessionId/prep: generated once, shared by members
export const sessionPrepResponseSchema = z.object({
  sessionId: z.uuid(),
  generatedAt: dateSchema,
  overview: z.string(),
  questions: z.array(
    z.object({
      text: z.string(),
      citation: z
        .object({ paperTitle: z.string(), sectionNumber: z.string() })
        .nullable(),
    }),
  ),
  readingGuide: z.array(
    z.object({
      section: z.string(),
      minutes: z.number().int(),
      focus: z.string(),
    }),
  ),
});
export type SessionPrepResponse = z.infer<typeof sessionPrepResponseSchema>;
