import { z } from 'zod';

// POST /email/unsubscribe?token=...: the signed token from an email's link
export const emailUnsubscribeQuerySchema = z.object({
  token: z.string().min(1).max(512),
});
export type EmailUnsubscribeQuery = z.infer<typeof emailUnsubscribeQuerySchema>;
