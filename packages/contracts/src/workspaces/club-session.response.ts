import { z } from 'zod';
import { dateSchema } from '../common';

export const clubSessionResponseSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  startsAt: dateSchema,
  location: z.string().nullable(), // null = online only
  meetingUrl: z.url().nullable(), // a session has a location, a link, or both
  host: z.object({ id: z.uuid(), name: z.string() }).nullable(), // null once their account is deleted
  focusPaper: z.object({ id: z.uuid(), title: z.string() }).nullable(),
  workspace: z.object({ id: z.uuid(), slug: z.string(), name: z.string() }),
});
export type ClubSessionResponse = z.infer<typeof clubSessionResponseSchema>;
