import { SetMetadata } from '@nestjs/common';
import type { RateLimitRule } from '../rate-limit.constants';

export const RATE_LIMIT_KEY = 'rateLimit';
export const SKIP_RATE_LIMIT_KEY = 'skipRateLimit';

/**
 * A tighter limit for an expensive route (a model call, an email), counted per
 * user, or per IP when signed out, in the route's own window. It adds to the
 * API-wide limits; it does not replace them. On a controller, each of its
 * routes gets this limit, counted together.
 */
export const RateLimit = (rule: RateLimitRule) =>
  SetMetadata(RATE_LIMIT_KEY, rule);

/** What `@SkipRateLimit()` stores; `{}` skips every limit. */
export type SkipRateLimitOptions = { perIp?: RateLimitRule };

/**
 * No API-wide limit: only for health checks and sign-out, which must
 * always work. `perIp` keeps a limit of the route's own, per client IP,
 * counted before the session is read (sign-out uses it).
 */
export const SkipRateLimit = (options: SkipRateLimitOptions = {}) =>
  SetMetadata(SKIP_RATE_LIMIT_KEY, options);
