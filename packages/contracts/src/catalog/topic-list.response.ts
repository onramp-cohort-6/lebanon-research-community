import { z } from 'zod';
import { topicSchema } from './topic.schema';

// GET /topics
export const topicListResponseSchema = z.object({
  topics: z.array(topicSchema),
});
export type TopicListResponse = z.infer<typeof topicListResponseSchema>;
