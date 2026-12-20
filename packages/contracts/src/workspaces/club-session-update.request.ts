import { z } from 'zod';
import { clubSessionCreateRequestSchema } from './club-session-create.request';

// PATCH /workspaces/:id/sessions/:sessionId: the whole session again, same
// shape as a new one.
export const clubSessionUpdateRequestSchema = clubSessionCreateRequestSchema;
export type ClubSessionUpdateRequest = z.input<
  typeof clubSessionUpdateRequestSchema
>;
export type ClubSessionUpdateBody = z.output<
  typeof clubSessionUpdateRequestSchema
>;
