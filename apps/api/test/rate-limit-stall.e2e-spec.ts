import { Controller, Get } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import Redis from 'ioredis';
import { connect, createServer, type AddressInfo, type Socket } from 'net';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { Public, SkipRateLimit } from '../src/auth/decorators';
import {
  API_RATE_LIMITS,
  LIMITER_REDIS_CLIENT,
} from '../src/auth/rate-limit.constants';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { SessionService } from '../src/auth/session.service';
import { PrismaService } from '../src/database/prisma.service';

@Controller('rate-limit-stall-probe')
class ProbeController {
  @Public()
  @Get('limited')
  limited() {
    return { ok: true };
  }

  // Reads the session and nothing else in Redis, so its time is the session
  // read's, without the limiter's own wait
  @SkipRateLimit()
  @Get('session')
  session() {
    return { ok: true };
  }
}

/**
 * A TCP proxy in front of Redis. Once `stall()` is called, the first limiter
 * command seen on a connection is held back, with everything sent after it on
 * that same connection, as Redis answers a connection's commands in order.
 * Other connections keep working. So a session read is delayed here exactly
 * when it shares a connection with the limiter. Stalling every connection
 * instead would prove nothing: the session read would wait for Redis anyway.
 */
function stallingProxy(redisUrl: URL) {
  const sockets = new Set<Socket>();
  let stalling = false;
  let held = 0;
  const server = createServer((client) => {
    const upstream = connect(Number(redisUrl.port), redisUrl.hostname);
    let stuck = false;
    for (const socket of [client, upstream]) {
      sockets.add(socket);
      socket.on('error', () => socket.destroy());
    }
    client.on('data', (chunk) => {
      stuck ||= stalling && chunk.includes('ratelimit:');
      if (stuck) held++;
      else upstream.write(chunk);
    });
    upstream.pipe(client);
    client.on('close', () => upstream.destroy());
  });

  return {
    async listen() {
      await new Promise<void>((resolve) =>
        server.listen(0, '127.0.0.1', resolve),
      );
      const url = new URL(redisUrl);
      url.hostname = '127.0.0.1';
      url.port = String((server.address() as AddressInfo).port);
      return url.toString();
    },
    stall: () => {
      stalling = true;
    },
    held: () => held,
    close() {
      sockets.forEach((socket) => socket.destroy());
      server.close();
    },
  };
}

// Needs Redis and Postgres: run `npm run services:init` first.
describe('API-wide rate limit during a Redis stall (e2e)', () => {
  const redisUrl = process.env.REDIS_URL;
  const proxy = stallingProxy(new URL(redisUrl));
  const run = Date.now().toString(36);
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let cookie: string;
  let userId: string;

  beforeAll(async () => {
    // Every Redis connection of this app goes through the proxy
    process.env.REDIS_URL = await proxy.listen();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [ProbeController],
    })
      // RedisModule reads the URL checked when AppModule was loaded, before the
      // proxy existed
      .overrideProvider('REDIS_CLIENT')
      .useFactory({ factory: () => new Redis(process.env.REDIS_URL) })
      .overrideProvider(API_RATE_LIMITS)
      .useValue({
        perIp: { limit: 1000, windowSeconds: 60 },
        perUser: { limit: 1000, windowSeconds: 60 },
      })
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    setupApp(app);
    await app.listen(0);
    prisma = app.get(PrismaService);

    const limiter = app.get<Redis>(LIMITER_REDIS_CLIENT);
    if (limiter.status !== 'ready') {
      await new Promise((resolve) => limiter.once('ready', resolve));
    }

    const user = await prisma.user.create({
      data: { email: `stall-${run}@rate-limit-test.example`, name: 'stall' },
    });
    userId = user.id;
    const session = await app.get(SessionService).createSession(user.id);
    cookie = `${SESSION_COOKIE_NAME}=${session}`;
  });

  afterAll(async () => {
    // Guarded: with userId undefined, Prisma drops the filter and deletes every user
    if (userId) await prisma.user.deleteMany({ where: { id: userId } });
    await app?.close();
    proxy.close();
    process.env.REDIS_URL = redisUrl;
  });

  it('does not delay a session read behind queued limiter commands', async () => {
    const get = (path: string) =>
      request(app.getHttpServer()).get(`/rate-limit-stall-probe/${path}`);
    proxy.stall();
    const limited = Promise.all(
      Array.from({ length: 50 }, () =>
        get('limited').then((res) => res.status),
      ),
    );
    // The limiter's commands are now stuck on their way to Redis
    while (proxy.held() === 0) {
      await new Promise((resolve) => setImmediate(resolve));
    }

    const started = Date.now();
    await get('session').set('Cookie', cookie).timeout(3000).expect(200);
    expect(Date.now() - started).toBeLessThan(1000);

    // The API-wide limits let their requests through
    expect(await limited).toEqual(Array.from({ length: 50 }, () => 200));
  });
});
