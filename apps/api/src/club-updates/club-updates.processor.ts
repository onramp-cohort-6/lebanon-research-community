import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { ClubUpdatesService } from './club-updates.service';
import {
  CLUB_UPDATES_JOBS,
  CLUB_UPDATES_QUEUE,
  type SendJobData,
} from './club-updates.constants';

/**
 * When this run of the daily schedule was due. The scheduler creates the next
 * run while the current one starts, so job.timestamp is a day early; it keeps
 * the due time in opts.prevMillis, which a retry also keeps.
 */
export function scheduledAt(job: Pick<Job, 'opts' | 'timestamp'>): Date {
  return new Date(job.opts.prevMillis ?? job.timestamp);
}

@Processor(CLUB_UPDATES_QUEUE)
export class ClubUpdatesProcessor extends WorkerHost {
  private readonly logger = new Logger(ClubUpdatesProcessor.name);

  constructor(private readonly updates: ClubUpdatesService) {
    super();
  }

  /** Errors propagate on purpose: BullMQ retries the job with backoff. */
  async process(job: Job): Promise<void> {
    if (job.name === CLUB_UPDATES_JOBS.PLAN) {
      const people = await this.updates.plan(scheduledAt(job));
      this.logger.log(`club updates planned for ${people} people`);
    } else if (job.name === CLUB_UPDATES_JOBS.SEND) {
      await this.updates.send(job.data as SendJobData);
    } else {
      this.logger.warn(`Unknown job type: ${job.name}`);
    }
  }

  /** Logged once when the retries run out: what an alert watches for. */
  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, error: Error): void {
    if (!job) return;
    if (job.attemptsMade < (job.opts.attempts ?? 1)) return;
    this.logger.error(
      `club updates job ${job.id} (${job.name}) failed for good: ${error.message}`,
    );
  }
}
