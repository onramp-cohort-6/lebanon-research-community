import { z } from 'zod';
import { emailCategorySchema } from './email-preferences.response';

// POST /email/unsubscribe: the category that is now off
export const emailUnsubscribeResponseSchema = z.object({
  category: emailCategorySchema,
});
export type EmailUnsubscribeResponse = z.infer<
  typeof emailUnsubscribeResponseSchema
>;
