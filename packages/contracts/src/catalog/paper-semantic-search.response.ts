import { z } from 'zod';
import { paperMatchSchema } from './paper-match.schema';

export const paperSemanticSearchResponseSchema = z.object({
  results: z.array(paperMatchSchema),
});
export type PaperSemanticSearchResponse = z.infer<
  typeof paperSemanticSearchResponseSchema
>;
