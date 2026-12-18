import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import Redis from 'ioredis';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { AuthGuard } from './guards/auth.guard';
import { PlatformAdminGuard } from './guards/platform-admin.guard';
import { WorkspaceGuard } from './guards/workspace.guard';
import { RateLimitService } from './rate-limit.service';
import { SessionService } from './session.service';
import { MailModule } from '../mail/mail.module';

@Module({
  imports: [MailModule],
  providers: [
    AuthService,
    SessionService,
    RateLimitService,
    {
      provide: 'REDIS_CLIENT',
      useFactory: () => {
        return new Redis(process.env.REDIS_URL);
      },
    },
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PlatformAdminGuard,
    },
    // After AuthGuard, which sets request.user: global guards run in this order
    {
      provide: APP_GUARD,
      useClass: WorkspaceGuard,
    },
  ],
  controllers: [AuthController],
  exports: [AuthService, SessionService, RateLimitService],
})
export class AuthModule {}
