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
]);
export type AiFeature = z.infer<typeof aiFeatureSchema>;
