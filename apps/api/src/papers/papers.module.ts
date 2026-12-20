import { Logger, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { FilesModule } from '../files/files.module';
import { FakePaperLookup, HttpPaperLookup } from './paper-lookup';
import { PapersController } from './papers.controller';
import { PaperIndexProcessor, PaperLookupProcessor } from './papers.processor';
import { PapersService } from './papers.service';
import {
  PAPER_INDEX_QUEUE,
  PAPER_LOOKUP,
  PAPER_LOOKUP_QUEUE,
} from './papers.constants';

@Module({
  imports: [
    ConfigModule,
    FilesModule,
    BullModule.registerQueue(
      {
        name: PAPER_LOOKUP_QUEUE,
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: 'exponential', delay: 5000 },
          // The fixed job id lets a later add queue the paper again
          removeOnComplete: true,
          removeOnFail: true,
        },
      },
      {
        name: PAPER_INDEX_QUEUE,
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: 'exponential', delay: 5000 },
          removeOnComplete: 1000,
          removeOnFail: 1000,
        },
      },
    ),
  ],
  controllers: [PapersController],
  providers: [
    PapersService,
    PaperLookupProcessor,
    PaperIndexProcessor,
    {
      provide: PAPER_LOOKUP,
      // Tests never call Crossref or arXiv (NODE_ENV=test under Jest)
      useFactory: (config: ConfigService) => {
        const test = config.get<string>('NODE_ENV') === 'test';
        new Logger('PapersModule').log(
          `paper lookup: ${test ? 'fake' : 'Crossref and arXiv'}`,
        );
        return test ? new FakePaperLookup() : new HttpPaperLookup();
      },
      inject: [ConfigService],
    },
  ],
})
export class PapersModule {}
