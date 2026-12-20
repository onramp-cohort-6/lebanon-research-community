import { Module, OnApplicationBootstrap } from '@nestjs/common';
import { BullModule, InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { EmailPreferencesModule } from '../email-preferences/email-preferences.module';
import { MailModule } from '../mail/mail.module';
import { NotificationsController } from './notifications.controller';
import { NotificationsProcessor } from './notifications.processor';
import { NotificationsService } from './notifications.service';
import {
  NOTIFICATIONS_JOBS,
  NOTIFICATIONS_QUEUE,
  SWEEP_EVERY_MS,
} from './notifications.constants';

@Module({
  imports: [
    EmailPreferencesModule,
    MailModule,
    BullModule.registerQueue({
      name: NOTIFICATIONS_QUEUE,
      defaultJobOptions: {
        attempts: 5,
        backoff: { type: 'exponential', delay: 5_000, jitter: 0.5 },
        removeOnComplete: true,
        // Not kept: a kept failed job holds its job id, and the sweeper's
        // re-add would be ignored for days. The row stays PENDING, so the
        // sweeper retries it in 5 minutes; the "failed for good" line is logged.
        removeOnFail: true,
      },
    }),
  ],
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationsProcessor],
  exports: [NotificationsService],
})
export class NotificationsModule implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(NOTIFICATIONS_QUEUE) private readonly queue: Queue,
  ) {}

  /** One sweeper shared by every API instance (a job scheduler is idempotent). */
  async onApplicationBootstrap() {
    await this.queue.upsertJobScheduler(
      'notification-email-sweep',
      { every: SWEEP_EVERY_MS },
      { name: NOTIFICATIONS_JOBS.SWEEP },
    );
  }
}
