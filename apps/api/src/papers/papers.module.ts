import { Logger, Module, OnApplicationBootstrap } from '@nestjs/common';
import { BullModule, InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthModule } from '../auth/auth.module';
import { FilesModule } from '../files/files.module';
import { FakePaperLookup, HttpPaperLookup } from './paper-lookup';
import { PaperIndexService } from './indexing/paper-index.service';
import {
  FakePaperPdfSource,
  HttpPaperPdfSource,
} from './indexing/paper-pdf-source';
import { KeywordSearchService } from './keyword-search.service';
import { LibrarySearchService } from './library-search.service';
import { MeaningSearchService } from './meaning-search.service';
import { PaperReadsController } from './paper-reads.controller';
import { PaperReadsService } from './paper-reads.service';
import { PapersController } from './papers.controller';
import { PaperRatingsService } from './paper-ratings.service';
import { PaperDescribeService } from './describe/paper-describe.service';
import {
  PaperDescribeProcessor,
  PaperIndexProcessor,
  PaperLookupProcessor,
} from './papers.processor';
import { PapersService } from './papers.service';
import { AskService } from './ask/ask.service';
import { PaperChatsService } from './ask/chats.service';
import { ReadingService } from './reading/reading.service';
import {
  LOOKUP_SWEEP_EVERY_MS,
  PAPER_DESCRIBE_QUEUE,
  PAPER_INDEX_DEAD_QUEUE,
  PAPER_INDEX_QUEUE,
  PAPER_JOBS,
  PAPER_LOOKUP,
  PAPER_LOOKUP_QUEUE,
  PAPER_PDF_SOURCE,
} from './papers.constants';

@Module({
  imports: [
    AuthModule,
    ConfigModule,
    FilesModule,
    BullModule.registerQueue(
      {
        name: PAPER_LOOKUP_QUEUE,
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: 'exponential', delay: 5000 },
          // The fixed job id lets a later add or the sweep queue it again
          removeOnComplete: true,
          removeOnFail: true,
        },
      },
      {
        name: PAPER_DESCRIBE_QUEUE,
        defaultJobOptions: {
          attempts: 3,
          // 1.5 to 3 minutes in all, to outlast the AI provider's limit per
          // minute; the jitter spreads papers that were refused together
          backoff: { type: 'exponential', delay: 60_000, jitter: 0.5 },
          // The fixed job id lets the next club that adds the paper try again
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
      {
        // Indexing jobs that used all their tries, kept for a person to look
        // at; nothing consumes it (Retry on the paper queues a fresh job)
        name: PAPER_INDEX_DEAD_QUEUE,
        defaultJobOptions: { removeOnComplete: 1000, removeOnFail: 1000 },
      },
    ),
  ],
  controllers: [PapersController, PaperReadsController],
  providers: [
    PapersService,
    KeywordSearchService,
    PaperReadsService,
    PaperRatingsService,
    ReadingService,
    AskService,
    PaperChatsService,
    LibrarySearchService,
    MeaningSearchService,
    PaperDescribeService,
    PaperLookupProcessor,
    PaperDescribeProcessor,
    PaperIndexProcessor,
    PaperIndexService,
    {
      provide: PAPER_PDF_SOURCE,
      // Tests never download papers (NODE_ENV=test under Jest)
      useFactory: (config: ConfigService) =>
        config.get<string>('NODE_ENV') === 'test'
          ? new FakePaperPdfSource()
          : new HttpPaperPdfSource(),
      inject: [ConfigService],
    },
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
export class PapersModule implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(PAPER_LOOKUP_QUEUE) private readonly lookupQueue: Queue,
  ) {}

  /** One sweep for stuck lookups, shared by every API instance. */
  async onApplicationBootstrap() {
    await this.lookupQueue.upsertJobScheduler(
      'paper-lookup-sweep',
      { every: LOOKUP_SWEEP_EVERY_MS },
      { name: PAPER_JOBS.SWEEP },
    );
  }
}
