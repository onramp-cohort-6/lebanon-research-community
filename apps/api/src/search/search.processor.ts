import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { SearchIndexService } from './search-index.service';
import { PaperEmbeddingService } from './paper-embedding.service';
import {
  SEARCH_EMBED_QUEUE,
  SEARCH_JOBS,
  SEARCH_QUEUE,
  type SearchKind,
} from './search.constants';

/** Started by SearchModule, which leaves it off in tests (autorun: false). */
@Processor(SEARCH_QUEUE, { autorun: false })
export class SearchProcessor extends WorkerHost {
  private readonly logger = new Logger(SearchProcessor.name);

  constructor(private readonly index: SearchIndexService) {
    super();
  }

  async process(job: Job<{ kind?: SearchKind }>): Promise<number | void> {
    try {
      if (job.name === SEARCH_JOBS.SYNC) return await this.index.sync();
      if (job.name === SEARCH_JOBS.NIGHTLY) return await this.index.nightly();
      if (job.name === SEARCH_JOBS.REBUILD && job.data.kind) {
        return await this.index.rebuild(job.data.kind);
      }
      this.logger.warn(`Unknown job type: ${job.name}`);
    } catch (error) {
      this.logger.error(
        `search job ${job.name} failed: ${error instanceof Error ? error.stack : String(error)}`,
      );
      throw error;
    }
  }
}

/**
 * Its own queue: a slow AI call never holds up what search already has. A
 * failed run is not retried at once, the next one is a minute away.
 */
@Processor(SEARCH_EMBED_QUEUE, { autorun: false })
export class SearchEmbedProcessor extends WorkerHost {
  private readonly logger = new Logger(SearchEmbedProcessor.name);

  constructor(private readonly embedding: PaperEmbeddingService) {
    super();
  }

  async process(): Promise<number> {
    try {
      return await this.embedding.embedPending();
    } catch (error) {
      this.logger.error(`could not embed public papers: ${String(error)}`);
      throw error;
    }
  }
}
