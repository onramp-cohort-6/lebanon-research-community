import { Module, OnApplicationBootstrap } from '@nestjs/common';
import { BullModule, InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { RankingProcessor } from './ranking.processor';
import { RankingService } from './ranking.service';
import { InstitutionRankingService } from './institution-ranking.service';
import { RANKING_JOBS, RANKING_QUEUE } from './ranking.constants';

@Module({
  imports: [
    BullModule.registerQueue({
      name: RANKING_QUEUE,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5_000 },
        removeOnComplete: 100,
        removeOnFail: 500, // failed runs stay visible for inspection
      },
    }),
  ],
  providers: [RankingService, InstitutionRankingService, RankingProcessor],
  exports: [RankingService, InstitutionRankingService],
})
export class RankingModule implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(RANKING_QUEUE) private readonly queue: Queue,
    private readonly institutions: InstitutionRankingService,
  ) {}

  /** Recounts every night at 03:00 in Beirut, shared by every API instance (a job scheduler is idempotent). */
  async onApplicationBootstrap() {
    await this.queue.upsertJobScheduler(
      'club-ranking-nightly',
      { pattern: '0 3 * * *', tz: 'Asia/Beirut' },
      { name: RANKING_JOBS.RECOMPUTE },
    );
    await this.queue.upsertJobScheduler(
      'institution-ranking-nightly',
      { pattern: '0 3 * * *', tz: 'Asia/Beirut' },
      { name: RANKING_JOBS.RECOMPUTE_INSTITUTIONS },
    );
    // A fresh database gets its leaderboard without waiting for the night. The
    // fixed id keeps instances starting together to one job, and the job is
    // removed once done so that the id is free again.
    if (await this.institutions.isEmpty()) {
      await this.queue.add(
        RANKING_JOBS.RECOMPUTE_INSTITUTIONS,
        {},
        {
          jobId: 'institution-ranking-initial',
          removeOnComplete: true,
          removeOnFail: true,
        },
      );
    }
  }
}
