import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RateLimit, SkipRateLimit } from '../decorators';
import type { ApiRateLimits } from '../rate-limit.constants';
import type { RateLimitService } from '../rate-limit.service';
import { IpRateLimitGuard, UserRateLimitGuard } from './rate-limit.guard';

class PapersController {
  list() {}
  @RateLimit({ limit: 5, windowSeconds: 30 })
  ask() {}
  @SkipRateLimit()
  health() {}
  @SkipRateLimit({ perIp: { limit: 60, windowSeconds: 60 } })
  logout() {}
}

@RateLimit({ limit: 3, windowSeconds: 60 })
class DigestController {
  build() {}
}

describe('rate limit guards', () => {
  const limits: ApiRateLimits = {
    perIp: { limit: 600, windowSeconds: 60 },
    perUser: { limit: 120, windowSeconds: 60 },
  };
  const consumeLeniently = jest
    .fn<Promise<void>, [string, number, number, string?]>()
    .mockResolvedValue(undefined);
  const rateLimit = { consumeLeniently } as unknown as RateLimitService;
  const reflector = new Reflector();
  const ipGuard = new IpRateLimitGuard(reflector, rateLimit, limits);
  const userGuard = new UserRateLimitGuard(reflector, rateLimit, limits);

  const context = (
    controller: new () => object,
    handler: string,
    request: { ip?: string; user?: { id: string } },
  ) =>
    ({
      getClass: () => controller,
      getHandler: () =>
        (controller.prototype as Record<string, unknown>)[handler],
      switchToHttp: () => ({ getRequest: () => request }),
    }) as unknown as ExecutionContext;
  const keys = () => consumeLeniently.mock.calls.map((c) => c[0]);

  beforeEach(() => consumeLeniently.mockClear());

  it('counts every request per IP before sign-in', async () => {
    await ipGuard.canActivate(
      context(PapersController, 'list', { ip: '::ffff:203.0.113.7' }),
    );
    expect(consumeLeniently).toHaveBeenCalledWith(
      'api:ip:203.0.113.7',
      600,
      60,
      expect.any(String),
    );
  });

  it('counts a signed-in request per user', async () => {
    await userGuard.canActivate(
      context(PapersController, 'list', { ip: '1.2.3.4', user: { id: 'u1' } }),
    );
    expect(consumeLeniently).toHaveBeenCalledWith(
      'api:user:u1',
      120,
      60,
      expect.any(String),
    );
    expect(keys()).toEqual(['api:user:u1']);
  });

  it('leaves a signed-out request on a plain route to the IP limit', async () => {
    await userGuard.canActivate(
      context(PapersController, 'list', { ip: '1.2.3.4' }),
    );
    expect(consumeLeniently).not.toHaveBeenCalled();
  });

  it('adds a route’s own limit, in its own window per caller', async () => {
    await userGuard.canActivate(
      context(PapersController, 'ask', { ip: '1.2.3.4', user: { id: 'u1' } }),
    );
    expect(keys()).toEqual([
      'api:user:u1',
      'route:PapersController.ask:user:u1',
    ]);
    expect(consumeLeniently).toHaveBeenLastCalledWith(
      'route:PapersController.ask:user:u1',
      5,
      30,
      expect.any(String),
    );

    consumeLeniently.mockClear();
    await userGuard.canActivate(
      context(PapersController, 'ask', { ip: '1.2.3.4' }),
    );
    expect(keys()).toEqual(['route:PapersController.ask:ip:1.2.3.4']);
  });

  it('counts a controller’s limit for all its routes together', async () => {
    await userGuard.canActivate(
      context(DigestController, 'build', { user: { id: 'u1' } }),
    );
    expect(keys()).toContain('route:DigestController:user:u1');
  });

  it('skips both limits on a @SkipRateLimit() route', async () => {
    const ctx = context(PapersController, 'health', {
      ip: '1.2.3.4',
      user: { id: 'u1' },
    });
    await expect(ipGuard.canActivate(ctx)).resolves.toBe(true);
    await expect(userGuard.canActivate(ctx)).resolves.toBe(true);
    expect(consumeLeniently).not.toHaveBeenCalled();
  });

  it('counts only its own per-IP limit on a route that skips with perIp', async () => {
    const ctx = context(PapersController, 'logout', {
      ip: '::ffff:203.0.113.7',
      user: { id: 'u1' },
    });
    await ipGuard.canActivate(ctx);
    await userGuard.canActivate(ctx);
    expect(consumeLeniently.mock.calls).toEqual([
      [
        'route:PapersController.logout:ip:203.0.113.7',
        60,
        60,
        expect.any(String),
      ],
    ]);
  });

  it('lets the 429 through', async () => {
    const tooMany = new Error('429');
    consumeLeniently.mockRejectedValueOnce(tooMany);
    await expect(
      ipGuard.canActivate(context(PapersController, 'list', { ip: '1.2.3.4' })),
    ).rejects.toBe(tooMany);
  });
});
