import { z } from 'zod';
import { dateSchema } from '../common';

// A paper someone says is theirs, as only they see it
export const paperSubmissionResponseSchema = z.object({
  id: z.uuid(),
  // CHECKING: the background check runs. IN_REVIEW: a platform admin decides.
  status: z.enum(['CHECKING', 'IN_REVIEW', 'ACCEPTED', 'REFUSED']),
  paper: z.object({ id: z.uuid(), title: z.string() }),
  refusalReason: z.string().nullable(),
  createdAt: dateSchema,
});
export type PaperSubmissionResponse = z.infer<
  typeof paperSubmissionResponseSchema
>;
