import {
  Inject,
  Injectable,
  Logger,
  OnApplicationShutdown,
} from '@nestjs/common';
import Redis from 'ioredis';
import { TooManyRequestsException } from '../common/exceptions';
import {
  LENIENT_TIMEOUT_MS,
  LIMITER_REDIS_CLIENT,
} from './rate-limit.constants';
/** At most one "Redis is unreachable" warning in this many ms. */
const WARN_EVERY_MS = 60_000;

/**
 * Fixed-window counters in Redis, shared by every API instance.
 * Keys expire with their window, so nothing needs cleaning up.
 */
@Injectable()
export class RateLimitService implements OnApplicationShutdown {
  private readonly logger = new Logger(RateLimitService.name);
  private lastWarnAt = 0;

  constructor(
    @Inject('REDIS_CLIENT') private readonly redis: Redis,
    @Inject(LIMITER_REDIS_CLIENT) private readonly limiterRedis: Redis,
  ) {}

  onApplicationShutdown() {
    // Not quit(): without an offline queue it fails while Redis is away, and
    // no counter is worth waiting for
    this.limiterRedis.disconnect();
  }

  /**
   * Counts one hit and throws 429 once `limit` is passed within the window.
   * A Redis failure throws too: a sign-in or upload limit stays shut.
   */
  async consume(
    key: string,
    limit: number,
    windowSeconds: number,
    message?: string,
  ) {
    await this.count(this.redis, key, limit, windowSeconds, message);
  }

  /**
   * Like consume, but when Redis fails or takes over 500 ms the request goes
   * through, with a warning in the log: the API-wide limits must not take
   * every route down with Redis. Only the 429 is thrown. Counted on the
   * limiter's own connection, so a stall piles nothing onto the shared one.
   */
  async consumeLeniently(
    key: string,
    limit: number,
    windowSeconds: number,
    message?: string,
  ) {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`no answer in ${LENIENT_TIMEOUT_MS} ms`)),
        LENIENT_TIMEOUT_MS,
      );
    });
    try {
      await Promise.race([
        this.count(this.limiterRedis, key, limit, windowSeconds, message),
        timeout,
      ]);
    } catch (error) {
      if (error instanceof TooManyRequestsException) throw error;
      this.warnUnreachable(error);
    } finally {
      clearTimeout(timer);
    }
  }

  private async count(
    redis: Redis,
    key: string,
    limit: number,
    windowSeconds: number,
    message = 'Too many requests. Try again in a few minutes.',
  ) {
    const redisKey = `ratelimit:${key}`;
    const [[, count], , [, ttl]] = (await redis
      .multi()
      .incr(redisKey)
      .expire(redisKey, windowSeconds, 'NX')
      .ttl(redisKey)
      .exec()) as [[null, number], unknown, [null, number]];

    if (count > limit) {
      throw new TooManyRequestsException(message, Math.max(ttl, 1));
    }
  }

  private warnUnreachable(error: unknown) {
    const now = Date.now();
    if (now - this.lastWarnAt < WARN_EVERY_MS) return;
    this.lastWarnAt = now;
    const reason = error instanceof Error ? error.message : String(error);
    this.logger.warn(
      `Rate limits are off: Redis is unreachable (${reason}). Requests go through unlimited until it is back.`,
    );
  }
}
