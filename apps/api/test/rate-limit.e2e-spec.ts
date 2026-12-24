import { Controller, Get } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type Redis from 'ioredis';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { Public, RateLimit, SkipRateLimit } from '../src/auth/decorators';
import {
  API_RATE_LIMITS,
  LIMITER_REDIS_CLIENT,
  SIGN_OUT_RATE_LIMIT,
  type ApiRateLimits,
} from '../src/auth/rate-limit.constants';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { SessionService } from '../src/auth/session.service';
import { PrismaService } from '../src/database/prisma.service';

@Controller('rate-limit-probe')
class ProbeController {
  @Public()
  @Get('open')
  open() {
    return { ok: true };
  }

  @Get('signed-in')
  signedIn() {
    return { ok: true };
  }

  @Public()
  @RateLimit({ limit: 2, windowSeconds: 60 })
  @Get('expensive')
  expensive() {
    return { ok: true };
  }

  @Public()
  @SkipRateLimit()
  @Get('health')
  health() {
    return { ok: true };
  }
}

// Small limits, so a test can pass them. Every test sends from its own
// made-up address (X-Forwarded-For, trusted one hop) so tests and runs do not
// share counters. Needs Redis and Postgres: run `npm run services:init` first.
describe('API-wide rate limit (e2e)', () => {
  const limits: ApiRateLimits = {
    perIp: { limit: 5, windowSeconds: 60 },
    perUser: { limit: 3, windowSeconds: 60 },
  };
  const run = Date.now().toString(36);
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let redis: Redis;
  const userIds: string[] = [];
  let nextIp = 1;
  const freshIp = () => `198.51.100.${nextIp++}`;

  const signIn = async (label: string) => {
    const user = await prisma.user.create({
      data: { email: `${label}-${run}@rate-limit-test.example`, name: label },
    });
    userIds.push(user.id);
    const session = await app.get(SessionService).createSession(user.id);
    return `${SESSION_COOKIE_NAME}=${session}`;
  };
  const get = (path: string, ip: string, cookie?: string) => {
    const req = request(app.getHttpServer())
      .get(`/rate-limit-probe/${path}`)
      .set('X-Forwarded-For', ip);
    return cookie ? req.set('Cookie', cookie) : req;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [ProbeController],
    })
      .overrideProvider(API_RATE_LIMITS)
      .useValue(limits)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    setupApp(app);
    app.set('trust proxy', 1);
    await app.init();
    prisma = app.get(PrismaService);
    redis = app.get<Redis>('REDIS_CLIENT');
    // The limiter queues nothing before it is connected: a request sent
    // earlier would go through uncounted
    const limiter = app.get<Redis>(LIMITER_REDIS_CLIENT);
    if (limiter.status !== 'ready') {
      await new Promise((resolve) => limiter.once('ready', resolve));
    }

    // Counters from an earlier run of these made-up addresses
    const keys = await redis.keys('ratelimit:*198.51.100.*');
    if (keys.length) await redis.del(...keys);
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  it('limits every route per IP and answers 429 with Retry-After', async () => {
    const ip = freshIp();
    for (let i = 0; i < limits.perIp.limit; i++) {
      await get('open', ip).expect(200);
    }

    const res = await get('open', ip).expect(429);
    const retryAfter = Number(res.headers['retry-after']);
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(60);
    expect(res.body).toEqual({
      statusCode: 429,
      code: 'TOO_MANY_REQUESTS',
      message: expect.any(String) as string,
      requestId: res.headers['x-request-id'],
      retryAfterSeconds: retryAfter,
    });

    // Someone else is not affected
    await get('open', freshIp()).expect(200);
  });

  it('counts the IP of a session it has not checked yet', async () => {
    const ip = freshIp();
    for (let i = 0; i < limits.perIp.limit; i++) {
      await get('signed-in', ip, `${SESSION_COOKIE_NAME}=made-up`).expect(401);
    }
    await get('signed-in', ip, `${SESSION_COOKIE_NAME}=made-up`).expect(429);
  });

  it('limits a signed-in user, wherever they send from', async () => {
    const layla = await signIn('layla');
    const omar = await signIn('omar');
    for (let i = 0; i < limits.perUser.limit; i++) {
      await get('signed-in', freshIp(), layla).expect(200);
    }

    await get('signed-in', freshIp(), layla).expect(429);
    await get('signed-in', freshIp(), omar).expect(200);
  });

  it('adds a route’s own @RateLimit() on top', async () => {
    const ip = freshIp();
    await get('expensive', ip).expect(200);
    await get('expensive', ip).expect(200);
    await get('expensive', ip).expect(429);
    await get('open', ip).expect(200);
  });

  it('never limits a @SkipRateLimit() route', async () => {
    const ip = freshIp();
    for (let i = 0; i < limits.perIp.limit + 3; i++) {
      await get('health', ip).expect(200);
    }
  });

  it('limits sign-out per IP on its own, before the session is read', async () => {
    const ip = freshIp();
    const logout = () =>
      request(app.getHttpServer())
        .post('/auth/logout')
        .set('X-Forwarded-For', ip)
        .set('Cookie', `${SESSION_COOKIE_NAME}=made-up`);
    for (let i = 0; i < SIGN_OUT_RATE_LIMIT.limit; i++) {
      await logout().expect(401);
    }
    const res = await logout().expect(429);
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    // Counted apart from the API-wide limit: other routes still answer
    await get('open', ip).expect(200);
  });

  it('ignores X-Forwarded-For when no proxy is trusted', async () => {
    app.set('trust proxy', 0);
    try {
      const spoofed = freshIp();
      // Counted under the socket's address (loopback), maybe already over
      // the small limit here, so only the counters are checked
      await get('open', spoofed);
      expect(await redis.exists(`ratelimit:api:ip:${spoofed}`)).toBe(0);
      expect(await redis.keys('ratelimit:api:ip:*127.0.0.1')).not.toEqual([]);
    } finally {
      app.set('trust proxy', 1);
    }
  });
});
