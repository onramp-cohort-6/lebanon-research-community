import { Controller, Get, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { apiErrorResponseSchema, type ApiErrorResponse } from '@repo/contracts';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { Public } from '../src/auth/decorators';
import { PrismaService } from '../src/database/prisma.service';

@Controller('error-probe')
class ProbeController {
  constructor(private readonly prisma: PrismaService) {}

  /** A real database error: Prisma's message holds the SQL it ran */
  @Public()
  @Get('database')
  async database() {
    return this.prisma.$queryRawUnsafe(
      'SELECT secret_column FROM no_such_table_for_this_test',
    );
  }

  @Public()
  @Get('bug')
  bug() {
    throw new TypeError(
      "Cannot read properties of undefined (reading 'id') in /app/apps/api/src/papers/papers.service.ts",
    );
  }
}

// What a caller sees when something fails. Needs Postgres and Redis: run
// `npm run services:init` first.
describe('Error responses (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [ProbeController],
    }).compile();
    app = moduleRef.createNestApplication();
    // The 500s below log on purpose; keep the test output readable
    app.useLogger(false);
    setupApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it.each(['database', 'bug'])(
    'answers an unexpected %s error with a generic 500 and nothing internal',
    async (kind) => {
      const res = await request(app.getHttpServer())
        .get(`/error-probe/${kind}`)
        .expect(500);

      expect(res.body).toEqual({
        statusCode: 500,
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Something went wrong on our side. Please try again.',
        requestId: res.headers['x-request-id'],
      });
      for (const leak of [
        'no_such_table',
        'secret_column',
        'SELECT',
        'prisma',
        '/app/',
        '.ts',
        'TypeError',
        'stack',
      ]) {
        expect(res.text).not.toContain(leak);
      }
    },
  );

  it('answers a validation error with 400 and field messages only', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/magic-link')
      .send({ email: 42 })
      .expect(400);

    expect(apiErrorResponseSchema.strict().parse(res.body)).toEqual({
      statusCode: 400,
      code: 'BAD_REQUEST',
      message: 'Validation failed',
      requestId: res.headers['x-request-id'],
      errors: [{ field: 'email', message: expect.any(String) as string }],
    });
    expect(res.text).not.toMatch(/invalid_type|"path"|"expected"|"code":"inv/);
  });

  it('answers malformed JSON with the same shape', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/magic-link')
      .set('Content-Type', 'application/json')
      .send('{bad')
      .expect(400);
    expect(apiErrorResponseSchema.strict().safeParse(res.body).success).toBe(
      true,
    );
  });

  it('answers an oversized body with 413, not 500', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/magic-link')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ email: 'a'.repeat(200_000) }))
      .expect(413);
    expect(res.body).toMatchObject({
      statusCode: 413,
      code: 'PAYLOAD_TOO_LARGE',
      message: 'The request body is too large.',
    });
  });

  it('answers an unknown route with the same shape', async () => {
    const res = await request(app.getHttpServer())
      .get('/no-such-route')
      .expect(404);
    expect(res.body).toMatchObject({ statusCode: 404, code: 'NOT_FOUND' });
    expect((res.body as ApiErrorResponse).requestId).toBe(
      res.headers['x-request-id'],
    );
  });

  it('gives every response its own request ID', async () => {
    const a = await request(app.getHttpServer()).get('/');
    const b = await request(app.getHttpServer()).get('/');
    expect(a.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(a.headers['x-request-id']).not.toBe(b.headers['x-request-id']);
  });
});
