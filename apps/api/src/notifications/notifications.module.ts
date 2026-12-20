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
        // Failed jobs are the dead-letter list
        removeOnFail: { age: 7 * 24 * 3600 },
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
