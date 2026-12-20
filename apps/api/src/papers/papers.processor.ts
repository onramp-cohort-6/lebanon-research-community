import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PAPER_INDEX_QUEUE, PAPER_LOOKUP_QUEUE } from './papers.constants';
import {
  PapersService,
  type PaperIndexJob,
  type PaperLookupJob,
} from './papers.service';

/** Looks up a catalog entry's details from Crossref or arXiv. */
@Processor(PAPER_LOOKUP_QUEUE)
export class PaperLookupProcessor extends WorkerHost {
  private readonly logger = new Logger(PaperLookupProcessor.name);

  constructor(private readonly papers: PapersService) {
    super();
  }

  async process(job: Job<PaperLookupJob>): Promise<string> {
    const started = Date.now();
    const attempts = job.opts.attempts ?? 1;
    const status = await this.papers.lookup(
      job.data.paperId,
      job.attemptsMade + 1 >= attempts,
    );
    this.logger.log(
      `job ${job.id} paper ${job.data.paperId}: ${status} in ${Date.now() - started} ms (attempt ${job.attemptsMade + 1} of ${attempts})`,
    );
    return status;
  }
}

/**
 * Indexes a workspace's copy of a paper for search and AI. A stub until
 * task-20, which extracts, chunks and embeds inside the job's workspace
 * scope; the copy stays QUEUED until then.
 */
@Processor(PAPER_INDEX_QUEUE)
export class PaperIndexProcessor extends WorkerHost {
  private readonly logger = new Logger(PaperIndexProcessor.name);

  process(job: Job<PaperIndexJob>): Promise<void> {
    this.logger.log(
      `job ${job.id}: indexing of ${job.data.workspacePaperId} in workspace ${job.data.workspaceId} is not built yet (task-20)`,
    );
    return Promise.resolve();
  }
}
