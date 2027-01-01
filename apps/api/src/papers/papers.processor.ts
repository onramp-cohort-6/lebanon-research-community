import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job, UnrecoverableError } from 'bullmq';
import { AiProviderError } from '../ai/ai-provider';
import {
  PAPER_DESCRIBE_QUEUE,
  PAPER_INDEX_QUEUE,
  PAPER_JOBS,
  PAPER_LOOKUP_QUEUE,
} from './papers.constants';
import {
  PaperDescribeService,
  type PaperDescribeJob,
} from './describe/paper-describe.service';
import {
  PaperIndexService,
  type PaperIndexJob,
} from './indexing/paper-index.service';
import { PapersService, type PaperLookupJob } from './papers.service';

/**
 * Looks up a catalog entry's details from Crossref or arXiv, and runs the
 * scheduled sweep that re-queues lookups stuck in PENDING (task-74). A paper
 * that was found is then described (task-50).
 */
@Processor(PAPER_LOOKUP_QUEUE)
export class PaperLookupProcessor extends WorkerHost {
  private readonly logger = new Logger(PaperLookupProcessor.name);

  constructor(
    private readonly papers: PapersService,
    private readonly describing: PaperDescribeService,
  ) {
    super();
  }

  async process(job: Job<PaperLookupJob>): Promise<string> {
    if (job.name === PAPER_JOBS.SWEEP) {
      const queued = await this.papers.requeueStuckLookups();
      return `queued ${queued}, asked the type of ${await this.papers.fillTypes()}`;
    }
    const started = Date.now();
    const attempts = job.opts.attempts ?? 1;
    const status = await this.papers.lookup(
      job.data.paperId,
      job.attemptsMade + 1 >= attempts,
    );
    this.logger.log(
      `job ${job.id} paper ${job.data.paperId}: ${status} in ${Date.now() - started} ms (attempt ${job.attemptsMade + 1} of ${attempts})`,
    );
    // SKIPPED too: queueing may have failed on the try before, after the
    // details were saved. A paper already described costs no AI call.
    if (status === 'FOUND' || status === 'SKIPPED') {
      await this.describing.request(job.data.paperId);
    }
    return status;
  }
}

/**
 * Describes a public paper with AI (task-50). A failure shows nowhere: the
 * paper keeps no topics and no takeaway, and is tried again when the next club
 * adds it.
 */
@Processor(PAPER_DESCRIBE_QUEUE)
export class PaperDescribeProcessor extends WorkerHost {
  private readonly logger = new Logger(PaperDescribeProcessor.name);

  constructor(private readonly describing: PaperDescribeService) {
    super();
  }

  async process(job: Job<PaperDescribeJob>): Promise<string> {
    const attempts = job.opts.attempts ?? 1;
    const attempt = job.attemptsMade + 1;
    const about = `paper ${job.data.paperId}, attempt ${attempt} of ${attempts}`;
    try {
      const outcome = await this.describing.describe(
        job.data.paperId,
        attempt >= attempts,
      );
      this.logger.log(`${about}: ${outcome}`);
      return outcome;
    } catch (error) {
      this.logger.warn(`${about} failed: ${String(error)}`);
      // The same text would be refused again
      if (error instanceof AiProviderError && error.status === 'REFUSED') {
        throw new UnrecoverableError(error.message);
      }
      throw error;
    }
  }
}

/**
 * Indexes a workspace's copy of a paper for search and AI (task-20): text,
 * chunks, embeddings, inside the job's workspace. A failure retrying cannot
 * fix shows on the paper at once; any other is retried, and after the last
 * try the paper shows it too and the job goes to the dead-letter queue.
 */
@Processor(PAPER_INDEX_QUEUE)
export class PaperIndexProcessor extends WorkerHost {
  private readonly logger = new Logger(PaperIndexProcessor.name);

  constructor(private readonly indexing: PaperIndexService) {
    super();
  }

  async process(job: Job<PaperIndexJob>): Promise<string> {
    const started = Date.now();
    const attempts = job.opts.attempts ?? 1;
    const attempt = job.attemptsMade + 1;
    try {
      const outcome = await this.indexing.index(job.data, attempt);
      this.logger.log(
        `job ${job.id} paper ${job.data.workspacePaperId}: ${outcome} in ${Date.now() - started} ms (attempt ${attempt} of ${attempts})`,
      );
      return outcome;
    } catch (error) {
      const final = error instanceof UnrecoverableError;
      const lastTry = attempt >= attempts;
      this.logger.warn(
        `job ${job.id} paper ${job.data.workspacePaperId}: attempt ${attempt} of ${attempts} failed after ${Date.now() - started} ms${final ? ' for good' : lastTry ? ', no tries left' : ', will retry'}: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`,
      );
      if (final || lastTry) {
        // Only a reason written for members is shown; anything else is generic
        const reason = final
          ? error.message
          : `Indexing failed after ${attempts} tries. Try again later.`;
        try {
          await this.indexing.fail(job.data, reason, !final);
        } catch (failError) {
          // Marking it failed failed too (a database or Redis blip): log it,
          // and still end the job with its own error, so a job meant to stop
          // is not retried (review of #49)
          this.logger.error(
            `job ${job.id} paper ${job.data.workspacePaperId}: could not record the failure: ${failError instanceof Error ? (failError.stack ?? failError.message) : String(failError)}`,
          );
        }
      }
      throw error;
    }
  }
}
