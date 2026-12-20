import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { MailService } from './mail.service';
import { MailProcessor } from './mail.processor';
import { MailTransport } from './mail.transport';
import { UnsubscribeLinks } from './unsubscribe-links';
import { MAIL_QUEUE } from './mail.constants';

@Module({
  imports: [
    BullModule.registerQueue({
      name: MAIL_QUEUE,
      defaultJobOptions: {
        // 15 s doubling over 8 attempts: about half an hour in all, so a
        // short mail outage delays an email instead of losing it
        attempts: 8,
        backoff: { type: 'exponential', delay: 15_000, jitter: 0.5 },
        // Payloads contain sign-in links and invitation tokens, so completed
        // jobs are not kept
        removeOnComplete: true,
        // Failed jobs are the dead-letter list. A sign-in link in one has
        // expired after 15 minutes anyway.
        removeOnFail: { age: 7 * 24 * 3600 },
      },
    }),
  ],
  providers: [MailService, MailProcessor, MailTransport, UnsubscribeLinks],
  exports: [MailService, UnsubscribeLinks],
})
export class MailModule {}
