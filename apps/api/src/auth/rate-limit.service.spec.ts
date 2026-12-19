import { Logger } from '@nestjs/common';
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

  describe('consumeLeniently', () => {
    let warn: jest.SpyInstance;
    beforeEach(() => {
      warn = jest
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => undefined);
    });
    afterEach(() => {
      warn.mockRestore();
      jest.useRealTimers();
    });

    it('still throws 429 past the limit', async () => {
      exec.mockResolvedValue([
        [null, 4],
        [null, 0],
        [null, 30],
      ]);
      await expect(service.consumeLeniently('k', 3, 60)).rejects.toBeInstanceOf(
        TooManyRequestsException,
      );
    });

    it('lets the request through when Redis fails, and warns', async () => {
      exec.mockRejectedValue(new Error('ECONNREFUSED'));
      await expect(
        service.consumeLeniently('k', 3, 60),
      ).resolves.toBeUndefined();
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('ECONNREFUSED'),
      );
    });

    it('lets the request through when Redis does not answer in time', async () => {
      jest.useFakeTimers();
      exec.mockReturnValue(new Promise(() => undefined));
      const pending = service.consumeLeniently('k', 3, 60);
      jest.advanceTimersByTime(500);
      await expect(pending).resolves.toBeUndefined();
    });

    it('warns at most once a minute while Redis is down', async () => {
      const quiet = new RateLimitService(redis);
      exec.mockRejectedValue(new Error('down'));
      await quiet.consumeLeniently('k', 3, 60);
      await quiet.consumeLeniently('k', 3, 60);
      expect(warn).toHaveBeenCalledTimes(1);
    });
  });
});
