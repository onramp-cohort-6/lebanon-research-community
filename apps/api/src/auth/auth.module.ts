import { ConfigModule, ConfigService } from '@nestjs/config';
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import Redis from 'ioredis';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { AuthGuard } from './guards/auth.guard';
import { PlatformAdminGuard } from './guards/platform-admin.guard';
import { WorkspaceGuard } from './guards/workspace.guard';
import {
  IpRateLimitGuard,
  UserRateLimitGuard,
} from './guards/rate-limit.guard';
import {
  API_RATE_LIMITS,
  apiRateLimits,
  LENIENT_TIMEOUT_MS,
  LIMITER_REDIS_CLIENT,
} from './rate-limit.constants';
import { RateLimitService } from './rate-limit.service';
import { SessionService } from './session.service';
import { MailModule } from '../mail/mail.module';

@Module({
  imports: [ConfigModule, MailModule],
  providers: [
    AuthService,
    SessionService,
    RateLimitService,
    {
      provide: API_RATE_LIMITS,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        apiRateLimits(config.get<number>('API_RATE_LIMIT_PER_IP')),
    },
    {
      provide: 'REDIS_CLIENT',
      useFactory: () => {
        return new Redis(process.env.REDIS_URL);
      },
    },
    // Used only by the API-wide limits: a command fails instead of waiting
    // while Redis is away or stalled
    {
      provide: LIMITER_REDIS_CLIENT,
      useFactory: () => {
        return new Redis(process.env.REDIS_URL, {
          connectionName: 'cedar-api-limiter',
          enableOfflineQueue: false,
          commandTimeout: LENIENT_TIMEOUT_MS,
          maxRetriesPerRequest: 1,
        });
      },
    },
    // Global guards run in the order they are listed here.
    // Per IP, before the session lookup
    {
      provide: APP_GUARD,
      useClass: IpRateLimitGuard,
    },
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
    // After AuthGuard, which sets request.user; before any other lookup
    {
      provide: APP_GUARD,
      useClass: UserRateLimitGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PlatformAdminGuard,
    },
    // After AuthGuard, which sets request.user
    {
      provide: APP_GUARD,
      useClass: WorkspaceGuard,
    },
  ],
  controllers: [AuthController],
  exports: [AuthService, SessionService, RateLimitService],
})
export class AuthModule {}
