/** A number of requests allowed in a window of seconds. */
export interface RateLimitRule {
  limit: number;
  windowSeconds: number;
}

/** The limits every route has, unless it is marked `@SkipRateLimit()`. */
export interface ApiRateLimits {
  /**
   * Every request, before the session is even read, per client IP. Generous:
   * a whole campus can share one address.
   */
  perIp: RateLimitRule;
  /** Every signed-in request, per user. */
  perUser: RateLimitRule;
}

/**
 * Injection token of the Redis connection used only by the API-wide limits, so
 * their commands never queue ahead of session reads or the sign-in and upload
 * limits on `REDIS_CLIENT`.
 */
export const LIMITER_REDIS_CLIENT = 'LIMITER_REDIS_CLIENT';

/** How long the API-wide limits wait for Redis before letting a request in. */
export const LENIENT_TIMEOUT_MS = 500;

/** Injection token, so a test can set small limits. */
export const API_RATE_LIMITS = Symbol('API_RATE_LIMITS');

export const DEFAULT_API_RATE_LIMITS: ApiRateLimits = {
  perIp: { limit: 600, windowSeconds: 60 },
  perUser: { limit: 120, windowSeconds: 60 },
};

/**
 * The limits in use: the defaults, with the per-IP limit raised when
 * API_RATE_LIMIT_PER_IP is set (test runs only; env.ts refuses it in
 * production).
 */
export function apiRateLimits(perIpLimit?: number): ApiRateLimits {
  if (!perIpLimit) return DEFAULT_API_RATE_LIMITS;
  return {
    ...DEFAULT_API_RATE_LIMITS,
    perIp: { ...DEFAULT_API_RATE_LIMITS.perIp, limit: perIpLimit },
  };
}

/**
 * For every route that calls a model: `@RateLimit(AI_RATE_LIMIT)`. Protects
 * the Gemini spend cap; the workspace's monthly AI limit still applies.
 */
export const AI_RATE_LIMIT: RateLimitRule = { limit: 20, windowSeconds: 60 };

/**
 * Sign-out skips the API-wide limits, so a busy campus can never block it,
 * but keeps this one per IP, counted before the session is read: a flood of
 * made-up cookies stops here instead of costing a session lookup each.
 */
export const SIGN_OUT_RATE_LIMIT: RateLimitRule = {
  limit: 60,
  windowSeconds: 60,
};

export const TOO_MANY_REQUESTS =
  'Too many requests. Please wait a moment and try again.';
