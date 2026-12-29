import { z } from 'zod';

// Every model call is metered under one of these, for quotas and cost reports
export const aiFeatureSchema = z.enum([
  'PAPER_SUMMARY',
  'PAPER_QUESTION',
  'LIBRARY_QUESTION',
  'SEMANTIC_SEARCH',
  'DIGEST',
  'POST_ASSIST',
  'SESSION_PREP',
  'ACHIEVEMENT_EXTRACT',
  'PAPER_INDEX', // embedding a paper's chunks (task-20)
  'PAPER_DESCRIBE', // a new public paper's topics and takeaway (task-50)
  'PAPER_EMBED', // a public paper's title and abstract, for search by meaning (task-111)
]);
export type AiFeature = z.infer<typeof aiFeatureSchema>;
