import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { RankingService } from './ranking.service';
import { InstitutionRankingService } from './institution-ranking.service';
import { RANKING_JOBS, RANKING_QUEUE } from './ranking.constants';

@Processor(RANKING_QUEUE)
export class RankingProcessor extends WorkerHost {
  private readonly logger = new Logger(RankingProcessor.name);

  constructor(
    private readonly ranking: RankingService,
    private readonly institutions: InstitutionRankingService,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name === RANKING_JOBS.RECOMPUTE) {
      const { clubs, platformAverage } = await this.ranking.recompute();
      this.logger.log(
        `recounted ${clubs} clubs, platform average ${platformAverage.toFixed(3)}`,
      );
    } else if (job.name === RANKING_JOBS.RECOMPUTE_INSTITUTIONS) {
      const ranked = await this.institutions.recompute();
      this.logger.log(`ranked ${ranked} institutions`);
    } else {
      this.logger.warn(`Unknown job type: ${job.name}`);
    }
  }
}
