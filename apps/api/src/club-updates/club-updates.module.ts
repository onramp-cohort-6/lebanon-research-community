import { Module, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BullModule, InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { MailModule } from '../mail/mail.module';
import { EmailPreferencesModule } from '../email-preferences/email-preferences.module';
import { ClubUpdatesService } from './club-updates.service';
import { ClubUpdatesProcessor } from './club-updates.processor';
import {
  CLUB_UPDATES_JOBS,
  CLUB_UPDATES_QUEUE,
  CLUB_UPDATES_SCHEDULER,
} from './club-updates.constants';

@Module({
  imports: [
    ConfigModule,
    MailModule,
    EmailPreferencesModule,
    BullModule.registerQueue({
      name: CLUB_UPDATES_QUEUE,
      defaultJobOptions: {
        attempts: 5,
        backoff: { type: 'exponential', delay: 5_000, jitter: 0.5 },
        removeOnComplete: true,
        // Failed jobs are the dead-letter list
        removeOnFail: { age: 7 * 24 * 3600 },
      },
    }),
  ],
  providers: [ClubUpdatesService, ClubUpdatesProcessor],
  exports: [ClubUpdatesService],
})
export class ClubUpdatesModule implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(CLUB_UPDATES_QUEUE) private readonly queue: Queue,
    private readonly config: ConfigService,
  ) {}

  /** One summary a day at 08:00 in Beirut, shared by every API instance (a job scheduler is idempotent). */
  async onApplicationBootstrap() {
    // Test runs share one Redis and start the plan themselves. A daily slot
    // kept from an earlier run fires as soon as a test app boots if 08:00 has
    // passed since, and emails the people the tests just made: remove it.
    if (!schedulesDailyEmail(this.config.get<string>('NODE_ENV'))) {
      await this.queue.removeJobScheduler(CLUB_UPDATES_SCHEDULER);
      return;
    }
    await this.queue.upsertJobScheduler(
      CLUB_UPDATES_SCHEDULER,
      { pattern: '0 8 * * *', tz: 'Asia/Beirut' },
      { name: CLUB_UPDATES_JOBS.PLAN },
    );
  }
}

/** Every environment but a test run sends the daily summary. */
export function schedulesDailyEmail(nodeEnv: string | undefined): boolean {
  return nodeEnv !== 'test';
}
