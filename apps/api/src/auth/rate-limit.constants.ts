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

/** Injection token, so a test can set small limits. */
export const API_RATE_LIMITS = Symbol('API_RATE_LIMITS');

export const DEFAULT_API_RATE_LIMITS: ApiRateLimits = {
  perIp: { limit: 600, windowSeconds: 60 },
  perUser: { limit: 120, windowSeconds: 60 },
};

/**
 * For every route that calls a model: `@RateLimit(AI_RATE_LIMIT)`. Protects
 * the Gemini spend cap; the workspace's monthly AI limit still applies.
 */
export const AI_RATE_LIMIT: RateLimitRule = { limit: 20, windowSeconds: 60 };

export const TOO_MANY_REQUESTS =
  'Too many requests. Please wait a moment and try again.';
