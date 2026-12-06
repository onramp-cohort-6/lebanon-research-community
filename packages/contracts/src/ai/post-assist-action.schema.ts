import { z } from 'zod';

export const postAssistActionSchema = z.enum([
  'DRAFT', // turn rough notes into a post
  'POLISH', // fix grammar and tone, keep the meaning
  'SHORTEN',
  'FROM_PAPER', // write a post introducing the attached paper
]);
export type PostAssistAction = z.infer<typeof postAssistActionSchema>;
