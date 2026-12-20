import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { renderEmail } from '@repo/emails';
import { MailTransport } from './mail.transport';
import { MAIL_QUEUE, MAIL_JOBS, DEFAULT_MAIL_FROM } from './mail.constants';
import type { MailJob } from './mail.types';
import { CATEGORY_LABELS, UnsubscribeLinks } from './unsubscribe-links';

@Processor(MAIL_QUEUE)
export class MailProcessor extends WorkerHost {
  private readonly logger = new Logger(MailProcessor.name);

  constructor(
    private readonly transport: MailTransport,
    private readonly links: UnsubscribeLinks,
  ) {
    super();
  }

  /** Errors propagate on purpose: BullMQ retries the job with backoff. */
  async process(job: Job<MailJob>): Promise<void> {
    if (job.name !== MAIL_JOBS.SEND_EMAIL) {
      this.logger.warn(`Unknown job type: ${job.name}`);
      return;
    }
    const { template, to, props, unsubscribe } = job.data;
    const links = unsubscribe
      ? this.links.build(unsubscribe.userId, unsubscribe.category)
      : null;
    const { subject, html, text } = await renderEmail(
      template,
      props,
      unsubscribe && links
        ? {
            unsubscribe: {
              unsubscribeUrl: links.pageUrl,
              settingsUrl: `${process.env.APP_URL}/settings`,
              categoryLabel: CATEGORY_LABELS[unsubscribe.category],
            },
          }
        : undefined,
    );
    await this.transport.send({
      to,
      from: process.env.MAIL_FROM || DEFAULT_MAIL_FROM,
      subject,
      html,
      text,
      // RFC 8058: lets a mail app unsubscribe with one POST, no page
      headers: links
        ? {
            'List-Unsubscribe': `<${links.oneClickUrl}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
          }
        : undefined,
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
