import { z } from 'zod';

// What a paper is, from its Crossref or arXiv record. Only PUBLISHED_PAPER has
// been reviewed; OTHER is a DOI of something that is not a paper (a dataset).
export const paperTypeSchema = z.enum([
  'PUBLISHED_PAPER',
  'PREPRINT',
  'REPORT',
  'THESIS',
  'OTHER',
]);
export type PaperType = z.infer<typeof paperTypeSchema>;
