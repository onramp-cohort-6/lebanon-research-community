import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import {
  PAPER_SUBMISSION_JOBS,
  PAPER_SUBMISSION_QUEUE,
} from './publishing.constants';
import {
  PaperSubmissionsService,
  type PaperCheckJob,
} from './paper-submissions.service';

/** Checks papers people add, and the sweep that finds lost checks (task-115). */
@Processor(PAPER_SUBMISSION_QUEUE)
export class PaperSubmissionsProcessor extends WorkerHost {
  private readonly logger = new Logger(PaperSubmissionsProcessor.name);

  constructor(private readonly submissions: PaperSubmissionsService) {
    super();
  }

  async process(job: Job<PaperCheckJob>): Promise<string> {
    if (job.name === PAPER_SUBMISSION_JOBS.SWEEP) {
      return `queued ${await this.submissions.requeueStuck()}`;
    }
    const attempt = job.attemptsMade + 1;
    const attempts = job.opts.attempts ?? 1;
    const about = `submission ${job.data.submissionId}, attempt ${attempt} of ${attempts}`;
    try {
      const status = await this.submissions.check(
        job.data,
        attempt >= attempts,
      );
      this.logger.log(`${about}: ${status}`);
      return status;
    } catch (error) {
      this.logger.warn(`${about} failed: ${String(error)}`);
      throw error;
    }
  }
}
