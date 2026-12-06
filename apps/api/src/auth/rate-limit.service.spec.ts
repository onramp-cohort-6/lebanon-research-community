import { TooManyRequestsException } from '../common/exceptions';
import type Redis from 'ioredis';
import { RateLimitService } from './rate-limit.service';

describe('RateLimitService', () => {
  const exec = jest.fn();
  const chain = {
    incr: jest.fn().mockReturnThis(),
    expire: jest.fn().mockReturnThis(),
    ttl: jest.fn().mockReturnThis(),
    exec,
  };
  const redis = { multi: () => chain } as unknown as Redis;
  const service = new RateLimitService(redis);

  it('allows hits up to the limit and starts the window once', async () => {
    exec.mockResolvedValue([
      [null, 3],
      [null, 1],
      [null, 900],
    ]);

    await expect(service.consume('k', 3, 900)).resolves.toBeUndefined();
    expect(chain.expire).toHaveBeenCalledWith('ratelimit:k', 900, 'NX');
  });

  it('throws 429 with the time left once the limit is passed', async () => {
    exec.mockResolvedValue([
      [null, 4],
      [null, 0],
      [null, 120],
    ]);

    const error = await service.consume('k', 3, 900).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TooManyRequestsException);
    expect((error as TooManyRequestsException).getStatus()).toBe(429);
    expect((error as TooManyRequestsException).retryAfterSeconds).toBe(120);
  });
});
