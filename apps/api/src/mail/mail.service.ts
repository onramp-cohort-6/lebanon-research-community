import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { MAIL_JOBS, MAIL_QUEUE } from './mail.constants';
import type { MailJob } from './mail.types';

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
    opts: { required?: boolean; jobId?: string } = {},
  ): Promise<void> {
    try {
      // With Redis down, ioredis would hold the command until it reconnects:
      // give up after a few seconds instead of keeping the caller waiting
      await withTimeout(
        // A jobId makes the add a no-op while a job with that id is queued,
        // so a retried caller does not queue the same email twice
        opts.jobId
          ? this.queue.add(MAIL_JOBS.SEND_EMAIL, job, { jobId: opts.jobId })
          : this.queue.add(MAIL_JOBS.SEND_EMAIL, job),
        ENQUEUE_TIMEOUT_MS,
      );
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
