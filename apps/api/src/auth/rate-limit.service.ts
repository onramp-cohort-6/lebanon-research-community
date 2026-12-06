import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';

/**
 * Fixed-window counters in Redis, shared by every API instance.
 * Keys expire with their window, so nothing needs cleaning up.
 */
@Injectable()
export class RateLimitService {
  constructor(@Inject('REDIS_CLIENT') private readonly redis: Redis) {}

  /** Counts one hit and throws 429 once `limit` is passed within the window. */
  async consume(key: string, limit: number, windowSeconds: number) {
    const redisKey = `ratelimit:${key}`;
    const [[, count], , [, ttl]] = (await this.redis
      .multi()
      .incr(redisKey)
      .expire(redisKey, windowSeconds, 'NX')
      .ttl(redisKey)
      .exec()) as [[null, number], unknown, [null, number]];

    if (count > limit) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: 'Too many sign-in requests. Try again in a few minutes.',
          retryAfterSeconds: Math.max(ttl, 1),
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}
