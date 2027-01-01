import { z } from 'zod';
import { dateSchema } from '../common';

const person = z.object({ id: z.uuid(), name: z.string() });

// Why a person must decide. Each task that adds a source adds its reason.
export const paperReviewReasonSchema = z.enum(['AUTHOR_UNCLEAR']);
export type PaperReviewReason = z.infer<typeof paperReviewReasonSchema>;

// One entry of the platform admins' queue
export const paperReviewResponseSchema = z.object({
  id: z.uuid(),
  reason: paperReviewReasonSchema,
  createdAt: dateSchema,
  submitter: person.extend({
    headline: z.string(),
    affiliation: z.string().nullable(), // name of the primary one
  }),
  paper: z.object({
    id: z.uuid(),
    title: z.string(),
    venue: z.string().nullable(),
    year: z.number().int().nullable(),
    doi: z.string().nullable(),
    arxivId: z.string().nullable(),
    // In the paper's order: an author's place in it is their authorPosition
    authors: z.array(
      z.object({
        position: z.number().int(),
        name: z.string(),
        account: person.nullable(), // who already has this author
      }),
    ),
  }),
  suggestedPosition: z.number().int().nullable(), // null = no author is close
  decision: z.enum(['ACCEPTED', 'REFUSED']).nullable(), // null = open
  note: z.string().nullable(),
  decidedBy: person.nullable(),
  decidedAt: dateSchema.nullable(),
});
export type PaperReviewResponse = z.infer<typeof paperReviewResponseSchema>;
