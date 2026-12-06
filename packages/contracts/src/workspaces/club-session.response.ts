import { z } from 'zod';
import { dateSchema } from '../common';

export const clubSessionResponseSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  startsAt: dateSchema,
  location: z.string(), // a room, or "Online"
  meetingUrl: z.url().nullable(),
  host: z.object({ id: z.uuid(), name: z.string() }),
  focusPaper: z.object({ id: z.uuid(), title: z.string() }).nullable(),
  workspace: z.object({ id: z.uuid(), slug: z.string(), name: z.string() }),
});
export type ClubSessionResponse = z.infer<typeof clubSessionResponseSchema>;
