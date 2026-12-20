import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type Redis from 'ioredis';
import { AppModule } from './../src/app.module';
import { setupApp } from './../src/app.setup';
import { PrismaService } from './../src/database/prisma.service';
import { SessionService } from './../src/auth/session.service';

// Needs Postgres and Redis: run `npm run services:init` first.
// This is the only e2e file that calls POST /auth/magic-link: the per-IP limit
// test fills the IP counter, and jest runs e2e files in parallel.
describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let redis: Redis;
  let sessions: SessionService;
  const run = Date.now();
  const emailOf = (label: string) => `auth-e2e-${run}-${label}@example.com`;

  const clearLimits = async () => {
    const keys = await redis.keys('ratelimit:magic-link:*');
    if (keys.length) await redis.del(...keys);
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();

    prisma = app.get(PrismaService);
    redis = app.get<Redis>('REDIS_CLIENT');
    sessions = app.get(SessionService);

    // The sign-in limits count per IP, and every test run comes from the
    // same address: start each run with fresh counters
    await clearLimits();
  });

  afterAll(async () => {
    await prisma.magicLink.deleteMany({
      where: { email: { startsWith: `auth-e2e-${run}-` } },
    });
    // Sessions go with their user (cascade)
    await prisma.user.deleteMany({
      where: { email: { startsWith: `auth-e2e-${run}-` } },
    });
    await clearLimits();
    await app.close();
  });

  const requestLink = async (email: string): Promise<string> => {
    await request(app.getHttpServer())
      .post('/auth/magic-link')
      .send({ email })
      .expect(200);
    const link = await prisma.magicLink.findFirst({
      where: { email },
      orderBy: { createdAt: 'desc' },
    });
    if (!link) throw new Error(`No magic link stored for ${email}`);
    return link.token;
  };

  const verify = (token: string) =>
    request(app.getHttpServer())
      .post('/auth/magic-link/verify')
      .send({ token });

  const cookieOf = (res: request.Response): string => {
    const header = res.headers['set-cookie'] as unknown as string[] | undefined;
    const cookie = header
      ?.map((c) => c.split(';')[0] ?? '')
      .find((c) => c.startsWith('cedarscholar_session='));
    if (!cookie) throw new Error('No session cookie in the response');
    return cookie;
  };

  const signIn = async (email: string) => {
    const res = await verify(await requestLink(email)).expect(200);
    const cookie = cookieOf(res);
    return { cookie, sessionId: cookie.split('=')[1] };
  };

  it('signs in with a link: it sets an http-only session cookie that opens /auth/me', async () => {
    const email = emailOf('signin');
    const res = await verify(await requestLink(email)).expect(200);

    const setCookie = (res.headers['set-cookie'] as unknown as string[]).join(
      '\n',
    );
    expect(setCookie).toContain('cedarscholar_session=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');

    const me = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Cookie', cookieOf(res))
      .expect(200);
    expect((me.body as { email: string }).email).toBe(email);
  });

  it('a link works only once', async () => {
    const token = await requestLink(emailOf('once'));

    await verify(token).expect(200);
    await verify(token).expect(404);
  });

  it('a newer link makes the older one unusable', async () => {
    const email = emailOf('newer');
    const first = await requestLink(email);
    const second = await requestLink(email);

    await verify(first).expect(404);
    await verify(second).expect(200);
  });

  it('an expired link does not sign in', async () => {
    const email = emailOf('expired-link');
    const token = await requestLink(email);
    await prisma.magicLink.updateMany({
      where: { email },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    await verify(token).expect(404);
    await expect(
      prisma.user.findUnique({ where: { email } }),
    ).resolves.toBeNull();
  });

  it('an unknown token does not sign in', async () => {
    await verify('0'.repeat(64)).expect(404);
  });

  it('logout ends the session', async () => {
    const { cookie, sessionId } = await signIn(emailOf('logout'));

    const out = await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Cookie', cookie)
      .expect(200);
    expect((out.headers['set-cookie'] as unknown as string[])[0]).toMatch(
      /^cedarscholar_session=;.*Expires=Thu, 01 Jan 1970/,
    );

    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Cookie', cookie)
      .expect(401);
    await expect(
      prisma.session.findUnique({ where: { id: sessionId } }),
    ).resolves.toBeNull();
    await expect(redis.exists(`session:${sessionId}`)).resolves.toBe(0);
  });

  describe('an expired session', () => {
    const expiredSession = async (label: string) => {
      const user = await prisma.user.create({
        data: { email: emailOf(label) },
      });
      const sessionId = await sessions.createSession(user.id);
      const expiresAt = new Date(Date.now() - 60_000);
      await prisma.session.updateMany({
        where: { id: sessionId },
        data: { expiresAt },
      });
      return { user, sessionId, expiresAt, key: `session:${sessionId}` };
    };

    it('no longer opens anything', async () => {
      const { user, sessionId, expiresAt, key } =
        await expiredSession('expired');
      await redis.set(
        key,
        JSON.stringify({ userId: user.id, expiresAt }),
        'KEEPTTL',
      );

      await request(app.getHttpServer())
        .get('/auth/me')
        .set('Cookie', `cedarscholar_session=${sessionId}`)
        .expect(401);
      await expect(
        prisma.session.findUnique({ where: { id: sessionId } }),
      ).resolves.toBeNull();
    });

    it('also fails after a cache miss', async () => {
      const { sessionId, key } = await expiredSession('expired-miss');
      await redis.del(key);

      await request(app.getHttpServer())
        .get('/auth/me')
        .set('Cookie', `cedarscholar_session=${sessionId}`)
        .expect(401);
      await expect(
        prisma.session.findUnique({ where: { id: sessionId } }),
      ).resolves.toBeNull();
    });
  });

  it.each([
    ['GET', '/auth/me'],
    ['POST', '/auth/logout'],
    ['GET', '/researchers'],
  ])('anonymous %s %s gets 401', async (method, path) => {
    const server = app.getHttpServer();
    const req =
      method === 'POST'
        ? request(server).post(path)
        : request(server).get(path);
    await req.expect(401);
  });

  it('POST /auth/magic-link accepts an unknown email (sign-up)', () => {
    return request(app.getHttpServer())
      .post('/auth/magic-link')
      .send({ email: '  Nobody@Example.com ' })
      .expect(200, { success: true });
  });

  it('POST /auth/magic-link answers 429 with Retry-After past the limit', async () => {
    const email = `limit-${Date.now()}@example.com`;
    const send = () =>
      request(app.getHttpServer()).post('/auth/magic-link').send({ email });

    for (let i = 0; i < 3; i++) await send().expect(200);
    const res = await send().expect(429);

    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    expect(res.body).toMatchObject({ statusCode: 429 });
  });

  // Sign-in delivery end to end (task-77): the real queue, worker, SMTP and
  // Mailpit. It lives here because only this file may call
  // POST /auth/magic-link (see the top of the file)
  describe('the mailing service', () => {
    const base = process.env.MAILPIT_API_URL;
    const address = emailOf('mailed');
    const find = async () => {
      const deadline = Date.now() + 10_000;
      while (Date.now() < deadline) {
        const res = await fetch(
          `${base}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`,
        );
        const body = (await res.json()) as {
          messages: { ID: string; Subject: string }[];
        };
        if (body.messages.length > 0) return body.messages;
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      return [];
    };

    afterAll(async () => {
      if (base) {
        await fetch(
          `${base}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`,
          { method: 'DELETE' },
        );
      }
    });

    it('sends the sign-in email through the queue and SMTP', async () => {
      if (!base) {
        throw new Error(
          'MAILPIT_API_URL is not set: this test reads the sent email from Mailpit (see apps/api/.env.example)',
        );
      }
      await clearLimits();

      await request(app.getHttpServer())
        .post('/auth/magic-link')
        .send({ email: address })
        .expect(200);

      const messages = await find();
      expect(messages).toHaveLength(1);
      expect(messages[0]?.Subject).toBe('Create your CedarScholar account');
      const full = (await (
        await fetch(`${base}/api/v1/message/${messages[0]?.ID}`)
      ).json()) as { HTML: string };
      expect(full.HTML).toContain('/auth/verify?token=');
    }, 20_000);
  });

  // Keep this test last: it fills the IP counter.
  // The limit is 20 an hour per IP, and every test comes from the same
  // address, so the test fills the counter instead of sending 20 requests.
  it('requests are limited per IP, across addresses', async () => {
    await clearLimits();
    const send = (label: string) =>
      request(app.getHttpServer())
        .post('/auth/magic-link')
        .send({ email: emailOf(label) });

    await send('ip-1').expect(200);

    const keys = await redis.keys('ratelimit:magic-link:ip:*');
    expect(keys).toHaveLength(1);
    await redis.set(keys[0] ?? '', '20', 'KEEPTTL');

    const res = await send('ip-2').expect(429);
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);

    await clearLimits();
  });
});
