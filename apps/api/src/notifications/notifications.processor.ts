import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../database/prisma.service';
import { EmailPreferencesService } from '../email-preferences/email-preferences.service';
import { MailService } from '../mail/mail.service';
import {
  NOTIFICATIONS_JOBS,
  NOTIFICATIONS_QUEUE,
  SWEEP_BATCH,
  SWEEP_GRACE_MS,
  type NotificationEmailJob,
} from './notifications.constants';
import { NotificationsService } from './notifications.service';

interface EmailRow {
  user_id: string;
  workspace_id: string | null;
  kind: string;
  text: string;
  href: string;
  email: string;
  name: string;
  still_member: boolean;
}

@Processor(NOTIFICATIONS_QUEUE)
export class NotificationsProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationsProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly emailPreferences: EmailPreferencesService,
    private readonly mail: MailService,
    private readonly notifications: NotificationsService,
  ) {
    super();
  }

  /** Errors propagate on purpose: BullMQ retries the job with backoff. */
  async process(job: Job): Promise<void> {
    if (job.name === NOTIFICATIONS_JOBS.EMAIL) {
      await this.sendEmail((job.data as NotificationEmailJob).notificationId);
    } else if (job.name === NOTIFICATIONS_JOBS.SWEEP) {
      await this.sweep();
    } else {
      this.logger.warn(`Unknown job type: ${job.name}`);
    }
  }

  /**
   * Sends the email of one notification, if the person still agrees and still
   * belongs to the club. Consent is read now, not when the notification was
   * written, so an unsubscribe in between is honored.
   */
  async sendEmail(notificationId: string): Promise<void> {
    // These functions run as the owner (SECURITY DEFINER): no scope is set
    const [row] = await this.prisma.$queryRaw<EmailRow[]>`
      SELECT * FROM app.notification_email(${notificationId}::uuid)`;
    // Not PENDING any more: a retry or the sweeper found it already handled
    if (!row) return;

    if (
      !row.still_member ||
      !(await this.emailPreferences.allows(row.user_id, 'NOTIFICATIONS'))
    ) {
      await this.close(notificationId, 'SKIPPED');
      return;
    }

    await this.mail.enqueue(
      {
        template: 'notification',
        to: row.email,
        props: {
          name: row.name || undefined,
          text: row.text,
          url: `${process.env.APP_URL}${row.href}`,
        },
        unsubscribe: { userId: row.user_id, category: 'NOTIFICATIONS' },
      },
      { required: true, jobId: `notification-${notificationId}` },
    );
    // A crash between the two calls leaves the row PENDING, so a retry queues
    // it again: the jobId stops that while the first job is still known, but
    // after it completes the person can get the email twice. Rare, and a
    // duplicate is better than a lost email.
    await this.close(notificationId, 'SENT');
  }

  /** Queues again every email that stayed PENDING past the grace period. */
  async sweep(): Promise<void> {
    const before = new Date(Date.now() - SWEEP_GRACE_MS);
    const rows = await this.prisma.$queryRaw<
      { id: string; workspace_id: string | null }[]
    >`SELECT id, workspace_id FROM app.pending_notification_emails(${before}::timestamptz, ${SWEEP_BATCH}::int)`;
    for (const row of rows) {
      await this.notifications.dispatch([row.id], row.workspace_id);
    }
    if (rows.length > 0) {
      this.logger.warn(`sweeper re-queued ${rows.length} notification emails`);
    }
  }

  private async close(id: string, status: 'SENT' | 'SKIPPED'): Promise<void> {
    await this.prisma
      .$executeRaw`SELECT app.set_notification_email(${id}::uuid, ${status}::text)`;
  }

  /**
   * Failed jobs stay in Redis for a week as the dead-letter list. This line,
   * logged once when the retries run out, is what an alert watches for.
   */
  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, error: Error): void {
    if (!job) return;
    if (job.attemptsMade < (job.opts.attempts ?? 1)) return;
    this.logger.error(
      `notification job ${job.id} (${job.name}) failed for good: ${error.message}`,
    );
  }
}
