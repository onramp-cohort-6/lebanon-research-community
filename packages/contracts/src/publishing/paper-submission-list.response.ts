import { z } from 'zod';
import { paperSubmissionResponseSchema } from './paper-submission.response';

// GET /paper-submissions/mine: the ones not on the profile, newest first
export const paperSubmissionListResponseSchema = z.object({
  submissions: z.array(paperSubmissionResponseSchema),
});
export type PaperSubmissionListResponse = z.infer<
  typeof paperSubmissionListResponseSchema
>;
