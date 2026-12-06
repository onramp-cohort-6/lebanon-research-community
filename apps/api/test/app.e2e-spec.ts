import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type Redis from 'ioredis';
import { AppModule } from './../src/app.module';
import { setupApp } from './../src/app.setup';

// Needs Postgres and Redis: run `npm run services:init` first
describe('App (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();

    // The sign-in limits count per IP, and every test run comes from the
    // same address: start each run with fresh counters
    const redis = app.get<Redis>('REDIS_CLIENT');
    const keys = await redis.keys('ratelimit:magic-link:*');
    if (keys.length) await redis.del(...keys);
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET / is public', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  it('GET /auth/me requires a session', () => {
    return request(app.getHttpServer()).get('/auth/me').expect(401);
  });

  it('GET /auth/me clears a stale session cookie', async () => {
    const response = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Cookie', 'cedarscholar_session=stale')
      .expect(401);

    expect(response.headers['set-cookie']?.[0]).toMatch(
      /^cedarscholar_session=;.*Expires=Thu, 01 Jan 1970/,
    );
  });

  it('POST /auth/magic-link validates the body', () => {
    return request(app.getHttpServer())
      .post('/auth/magic-link')
      .send({ email: 'not-an-email' })
      .expect(400);
  });

  it.each(['/institutions', '/organizations'])(
    'GET %s requires a session',
    (path) => request(app.getHttpServer()).get(path).expect(401),
  );

  it('PATCH /me requires a session', () => {
    return request(app.getHttpServer())
      .patch('/me')
      .send({ name: 'Layla Haddad' })
      .expect(401);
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
});
