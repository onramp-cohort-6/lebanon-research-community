import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { FilesService } from './files.service';
import { FILES_JOBS, FILES_QUEUE } from './files.constants';

@Processor(FILES_QUEUE)
export class FilesProcessor extends WorkerHost {
  private readonly logger = new Logger(FilesProcessor.name);

  constructor(private readonly filesService: FilesService) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name === FILES_JOBS.CLEANUP) {
      await this.filesService.cleanupAbandoned();
    } else {
      this.logger.warn(`Unknown job type: ${job.name}`);
    }
  }
}
