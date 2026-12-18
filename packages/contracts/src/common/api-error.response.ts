import { z } from 'zod';

/** One invalid field of a request, as a 400 lists it. */
export const fieldErrorSchema = z.object({
  /** Dotted path to the field, e.g. "email" or "affiliations.0.title" */
  field: z.string(),
  message: z.string(),
});
export type FieldError = z.infer<typeof fieldErrorSchema>;

/**
 * Body of every error the API answers. Never carries a stack trace, a query
 * or a file path: an unexpected error is a generic 500 and is logged on the
 * server under the same `requestId`, which is also the X-Request-Id header.
 */
export const apiErrorResponseSchema = z.object({
  statusCode: z.number().int(),
  /** The HTTP status as a name, e.g. BAD_REQUEST, TOO_MANY_REQUESTS */
  code: z.string(),
  message: z.string(),
  requestId: z.string(),
  /** On a 400 from request validation */
  errors: z.array(fieldErrorSchema).optional(),
  /** On a 429; the same seconds as the Retry-After header */
  retryAfterSeconds: z.number().int().optional(),
});
export type ApiErrorResponse = z.infer<typeof apiErrorResponseSchema>;
