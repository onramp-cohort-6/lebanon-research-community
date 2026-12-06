import { z } from 'zod';
import { dateSchema } from '../common';

// GET /me/digest: an AI summary of the week's posts in the caller's topics
// and clubs. Each point links back to the posts it was written from.
export const feedDigestResponseSchema = z.object({
  generatedAt: dateSchema,
  basedOnPostCount: z.number().int(),
  points: z.array(z.object({ text: z.string(), postIds: z.array(z.uuid()) })),
});
export type FeedDigestResponse = z.infer<typeof feedDigestResponseSchema>;
