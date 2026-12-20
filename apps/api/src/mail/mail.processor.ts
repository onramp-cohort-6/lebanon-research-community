import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { renderEmail } from '@repo/emails';
import { MailTransport } from './mail.transport';
import { MAIL_QUEUE, MAIL_JOBS, DEFAULT_MAIL_FROM } from './mail.constants';
import type { MailJob } from './mail.types';

@Processor(MAIL_QUEUE)
export class MailProcessor extends WorkerHost {
  private readonly logger = new Logger(MailProcessor.name);

  constructor(private readonly transport: MailTransport) {
    super();
  }

  /** Errors propagate on purpose: BullMQ retries the job with backoff. */
  async process(job: Job<MailJob>): Promise<void> {
    if (job.name !== MAIL_JOBS.SEND_EMAIL) {
      this.logger.warn(`Unknown job type: ${job.name}`);
      return;
    }
    const { template, to, props } = job.data;
    const { subject, html, text } = await renderEmail(template, props);
    await this.transport.send({
      to,
      from: process.env.MAIL_FROM || DEFAULT_MAIL_FROM,
      subject,
      html,
      text,
    });
    this.logger.log(`Job ${job.id} (${template}) sent`);
  }

  /**
   * Failed jobs stay in Redis for a week as the dead-letter list. This line,
   * logged once when the retries run out, is what an alert watches for.
   */
  @OnWorkerEvent('failed')
  onFailed(job: Job<MailJob> | undefined, error: Error): void {
    if (!job) return;
    if (job.attemptsMade < (job.opts.attempts ?? 1)) return;
    this.logger.error(
      `mail job ${job.id} (${job.data.template}) failed for good: ${error.message}`,
    );
  }
}
