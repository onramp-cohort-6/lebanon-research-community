import type { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { RetryAfterFilter } from './common/filters';

/**
 * HTTP setup shared by main.ts and the e2e tests
 */
export function setupApp(app: INestApplication) {
  // Enable cookie parsing for session management
  app.use(cookieParser());

  // Enable CORS for frontend
  app.enableCors({
    origin: process.env.APP_URL,
    credentials: true,
  });

  // 429 responses carry a Retry-After header
  app.useGlobalFilters(new RetryAfterFilter());

  // Run onModuleDestroy hooks (close Prisma + Redis) on SIGTERM/SIGINT
  app.enableShutdownHooks();
}
