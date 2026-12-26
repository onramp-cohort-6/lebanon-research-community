import { Logger } from '@nestjs/common';
import { TooManyRequestsException } from '../common/exceptions';
import type Redis from 'ioredis';
import { RateLimitService } from './rate-limit.service';

describe('RateLimitService', () => {
  const fakeRedis = () => {
    const exec = jest.fn();
    const chain = {
      incr: jest.fn().mockReturnThis(),
      expire: jest.fn().mockReturnThis(),
      ttl: jest.fn().mockReturnThis(),
      exec,
    };
    const disconnect = jest.fn();
    const redis = { multi: () => chain, disconnect } as unknown as Redis;
    return { redis, chain, exec, disconnect };
  };
  // The shared connection, and the one only the API-wide limits use
  const shared = fakeRedis();
  const limiter = fakeRedis();
  const service = new RateLimitService(shared.redis, limiter.redis);

  beforeEach(() => {
    shared.exec.mockReset();
    limiter.exec.mockReset();
  });

  it('allows hits up to the limit and starts the window once', async () => {
    shared.exec.mockResolvedValue([
      [null, 3],
      [null, 1],
      [null, 900],
    ]);

    await expect(service.consume('k', 3, 900)).resolves.toBeUndefined();
    expect(shared.chain.expire).toHaveBeenCalledWith('ratelimit:k', 900, 'NX');
  });

  it('throws 429 with the time left once the limit is passed', async () => {
    shared.exec.mockResolvedValue([
      [null, 4],
      [null, 0],
      [null, 120],
    ]);

    const error = await service.consume('k', 3, 900).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TooManyRequestsException);
    expect((error as TooManyRequestsException).getStatus()).toBe(429);
    expect((error as TooManyRequestsException).retryAfterSeconds).toBe(120);
  });

  it('counts on the shared connection and fails closed when it fails', async () => {
    shared.exec.mockRejectedValue(new Error('ECONNREFUSED'));

    await expect(service.consume('k', 3, 900)).rejects.toThrow('ECONNREFUSED');
    expect(limiter.exec).not.toHaveBeenCalled();
  });

  it('closes the limiter’s connection on shutdown', () => {
    service.onApplicationShutdown();

    expect(limiter.disconnect).toHaveBeenCalled();
    expect(shared.disconnect).not.toHaveBeenCalled();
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

    it('counts on the limiter’s connection, not the shared one', async () => {
      limiter.exec.mockResolvedValue([
        [null, 1],
        [null, 1],
        [null, 60],
      ]);
      await service.consumeLeniently('k', 3, 60);
      expect(limiter.exec).toHaveBeenCalledTimes(1);
      expect(shared.exec).not.toHaveBeenCalled();
    });

    it('still throws 429 past the limit', async () => {
      limiter.exec.mockResolvedValue([
        [null, 4],
        [null, 0],
        [null, 30],
      ]);
      await expect(service.consumeLeniently('k', 3, 60)).rejects.toBeInstanceOf(
        TooManyRequestsException,
      );
    });

    it('lets the request through when Redis fails, and warns', async () => {
      limiter.exec.mockRejectedValue(new Error('ECONNREFUSED'));
      await expect(
        service.consumeLeniently('k', 3, 60),
      ).resolves.toBeUndefined();
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('ECONNREFUSED'),
      );
    });

    it('lets the request through when Redis does not answer in time', async () => {
      jest.useFakeTimers();
      limiter.exec.mockReturnValue(new Promise(() => undefined));
      const pending = service.consumeLeniently('k', 3, 60);
      jest.advanceTimersByTime(500);
      await expect(pending).resolves.toBeUndefined();
    });

    it('warns at most once a minute while Redis is down', async () => {
      const quiet = new RateLimitService(shared.redis, limiter.redis);
      limiter.exec.mockRejectedValue(new Error('down'));
      await quiet.consumeLeniently('k', 3, 60);
      await quiet.consumeLeniently('k', 3, 60);
      expect(warn).toHaveBeenCalledTimes(1);
    });
  });
});
