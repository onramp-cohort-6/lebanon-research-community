import { z } from 'zod';

// GET /me/collaborators: profile embeddings plus shared topics and clubs
export const collaboratorSuggestionListResponseSchema = z.object({
  suggestions: z.array(
    z.object({
      researcher: z.object({
        id: z.uuid(),
        name: z.string(),
        headline: z.string(),
      }),
      reason: z.string(),
      sharedTopics: z.array(z.string()),
    }),
  ),
});
export type CollaboratorSuggestionListResponse = z.infer<
  typeof collaboratorSuggestionListResponseSchema
>;
