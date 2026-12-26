import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { ApiExceptionFilter } from './common/filters';
import { requestIdMiddleware } from './common/request-id.middleware';

/**
 * HTTP setup shared by main.ts and the e2e tests
 */
export function setupApp(app: INestApplication) {
  // How many proxies in front of the API may set X-Forwarded-For. 0 (local):
  // request.ip is the socket's address and the header is ignored, so nobody
  // can pick their own IP to dodge a rate limit
  const hops = app.get(ConfigService).get<number>('TRUST_PROXY_HOPS') ?? 0;
  (app as NestExpressApplication).set('trust proxy', hops);

  // Every request gets an ID, in the X-Request-Id header and in error bodies
  app.use(requestIdMiddleware);

  // Enable cookie parsing for session management
  app.use(cookieParser());

  // Enable CORS for frontend
  app.enableCors({
    origin: process.env.APP_URL,
    credentials: true,
    exposedHeaders: ['X-Request-Id', 'Retry-After'],
  });

  // Every error has one shape; a 500 never sends its details; a 429 carries
  // a Retry-After header
  app.useGlobalFilters(new ApiExceptionFilter());

  // On SIGTERM/SIGINT: finish running jobs (WorkerDrainService), then open
  // requests, then close Prisma, Redis and SMTP
  app.enableShutdownHooks();
}
