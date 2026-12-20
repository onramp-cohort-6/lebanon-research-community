import { z } from 'zod';

const blankAsNull = (value: string | null) => value || null;

// POST /workspaces/:id/sessions, for the club's moderators and admins. PATCH
// /workspaces/:id/sessions/:sessionId sends the whole session again
// (club-session-update.request.ts).
export const clubSessionCreateRequestSchema = z
  .object({
    title: z.string().trim().min(3, 'Enter a title').max(200),
    startsAt: z.iso.datetime({ offset: true, error: 'Pick a date and time' }),
    location: z
      .string()
      .trim()
      .max(200)
      .nullable()
      .default(null)
      .transform(blankAsNull), // null = online only
    // http(s) only: the link is shown as one members click
    meetingUrl: z
      .url({
        protocol: /^https?$/,
        error: 'Enter a link that starts with https://',
      })
      .max(2000)
      .or(z.literal(''))
      .nullable()
      .default(null)
      .transform(blankAsNull),
    hostId: z.uuid('Pick a host'), // a moderator or admin of the club
  })
  .refine((v) => v.location || v.meetingUrl, {
    message: 'Enter a place or an online link',
    path: ['location'],
  });
export type ClubSessionCreateRequest = z.input<
  typeof clubSessionCreateRequestSchema
>;
// After parsing: a blank place or link as null
export type ClubSessionCreateBody = z.output<
  typeof clubSessionCreateRequestSchema
>;
