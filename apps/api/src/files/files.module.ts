import { Module, OnApplicationBootstrap } from '@nestjs/common';
import { BullModule, InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { AuthModule } from '../auth/auth.module';
import { FilesController } from './files.controller';
import { FilesService } from './files.service';
import { FilesProcessor } from './files.processor';
import { FILES_JOBS, FILES_QUEUE } from './files.constants';

@Module({
  imports: [
    AuthModule,
    BullModule.registerQueue({
      name: FILES_QUEUE,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5_000 },
        removeOnComplete: 100,
        removeOnFail: 500, // failed runs stay visible for inspection
      },
    }),
  ],
  controllers: [FilesController],
  providers: [FilesService, FilesProcessor],
  exports: [FilesService],
})
export class FilesModule implements OnApplicationBootstrap {
  constructor(@InjectQueue(FILES_QUEUE) private readonly queue: Queue) {}

  /** One hourly cleanup, shared by every API instance (a job scheduler is idempotent). */
  async onApplicationBootstrap() {
    await this.queue.upsertJobScheduler(
      'files-cleanup-hourly',
      { every: 60 * 60 * 1000 },
      { name: FILES_JOBS.CLEANUP },
    );
  }
}
