import { Module, OnApplicationBootstrap } from '@nestjs/common';
import { BullModule, InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { RankingProcessor } from './ranking.processor';
import { RankingService } from './ranking.service';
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
  providers: [RankingService, RankingProcessor],
  exports: [RankingService],
})
export class RankingModule implements OnApplicationBootstrap {
  constructor(@InjectQueue(RANKING_QUEUE) private readonly queue: Queue) {}

  /** One recount a night at 03:00 in Beirut, shared by every API instance (a job scheduler is idempotent). */
  async onApplicationBootstrap() {
    await this.queue.upsertJobScheduler(
      'club-ranking-nightly',
      { pattern: '0 3 * * *', tz: 'Asia/Beirut' },
      { name: RANKING_JOBS.RECOMPUTE },
    );
  }
}
