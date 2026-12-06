import { z } from 'zod';

export const aiModeSchema = z.enum([
  'SUMMARY',
  'PLAIN_ENGLISH',
  'TECHNICAL',
  'GAPS',
]);
export type AiMode = z.infer<typeof aiModeSchema>;
