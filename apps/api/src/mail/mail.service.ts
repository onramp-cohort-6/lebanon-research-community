import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { MAIL_JOBS, MAIL_QUEUE } from './mail.constants';
import type { MailJob } from './mail.types';

/**
 * The only way to send an email. It queues the job and returns: nothing waits
 * for SMTP. Call it after your transaction commits, never inside one. An email
 * never decides whether the operation succeeded, so a queue failure is logged
 * and swallowed unless the email is the operation (the sign-in link).
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(@InjectQueue(MAIL_QUEUE) private readonly queue: Queue) {}

  async enqueue(
    job: MailJob,
    opts: { required?: boolean } = {},
  ): Promise<void> {
    try {
      await this.queue.add(MAIL_JOBS.SEND_EMAIL, job);
    } catch (error) {
      // Never log the props: they may hold a sign-in link
      this.logger.error(
        `Could not queue a "${job.template}" email: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      if (opts.required) throw error;
    }
  }
}
