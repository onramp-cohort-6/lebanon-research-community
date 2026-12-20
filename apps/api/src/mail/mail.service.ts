import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { MAIL_JOBS, MAIL_QUEUE } from './mail.constants';
import type { MailJob, SendInvitationJobData } from './mail.types';

const ENQUEUE_TIMEOUT_MS = 5_000;

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`queue did not answer within ${ms} ms`)),
      ms,
    );
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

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
    await this.add(MAIL_JOBS.SEND_EMAIL, job, `"${job.template}" email`, opts);
  }

  /**
   * Queues an invitation (task-14). The worker reads it inside its club, so a
   * withdrawn or replaced invitation sends nothing. Required: the email is
   * how the person learns of it, so a queue failure reaches the admin, who
   * sends it again (that replaces the invitation).
   */
  async enqueueInvitation(job: SendInvitationJobData): Promise<void> {
    await this.add(
      MAIL_JOBS.SEND_INVITATION,
      job,
      `invitation ${job.invitationId}`,
      {
        required: true,
      },
    );
  }

  private async add(
    name: string,
    data: MailJob | SendInvitationJobData,
    label: string,
    opts: { required?: boolean },
  ): Promise<void> {
    try {
      // With Redis down, ioredis would hold the command until it reconnects:
      // give up after a few seconds instead of keeping the caller waiting
      await withTimeout(this.queue.add(name, data), ENQUEUE_TIMEOUT_MS);
    } catch (error) {
      // Never log the payload: it may hold a sign-in link or a token
      this.logger.error(
        `Could not queue ${label}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      if (opts.required) throw error;
    }
  }
}
