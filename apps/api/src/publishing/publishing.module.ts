import { Module, OnApplicationBootstrap } from '@nestjs/common';
import { BullModule, InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { CatalogModule } from '../catalog/catalog.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PapersModule } from '../papers/papers.module';
import { PaperReviewsController } from './paper-reviews.controller';
import { PaperReviewsService } from './paper-reviews.service';
import { PaperSubmissionsController } from './paper-submissions.controller';
import { PaperSubmissionsProcessor } from './paper-submissions.processor';
import { PaperSubmissionsService } from './paper-submissions.service';
import {
  PAPER_SUBMISSION_JOBS,
  PAPER_SUBMISSION_QUEUE,
  SUBMISSION_SWEEP_EVERY_MS,
} from './publishing.constants';

@Module({
  imports: [
    CatalogModule,
    NotificationsModule,
    PapersModule,
    BullModule.registerQueue({
      name: PAPER_SUBMISSION_QUEUE,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000, jitter: 0.5 },
        // The fixed job id lets the sweep queue it again
        removeOnComplete: true,
        removeOnFail: true,
      },
    }),
  ],
  controllers: [PaperReviewsController, PaperSubmissionsController],
  providers: [
    PaperReviewsService,
    PaperSubmissionsService,
    PaperSubmissionsProcessor,
  ],
})
export class PublishingModule implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(PAPER_SUBMISSION_QUEUE) private readonly queue: Queue,
  ) {}

  /** One sweep, shared by every API instance. */
  async onApplicationBootstrap() {
    await this.queue.upsertJobScheduler(
      'paper-submission-sweep',
      { every: SUBMISSION_SWEEP_EVERY_MS },
      { name: PAPER_SUBMISSION_JOBS.SWEEP },
    );
  }
}
