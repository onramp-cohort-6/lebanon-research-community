import { Logger, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { FilesModule } from '../files/files.module';
import { FakePaperLookup, HttpPaperLookup } from './paper-lookup';
import { PaperIndexService } from './indexing/paper-index.service';
import {
  FakePaperPdfSource,
  HttpPaperPdfSource,
} from './indexing/paper-pdf-source';
import { LibrarySearchService } from './library-search.service';
import { PapersController } from './papers.controller';
import { PaperIndexProcessor, PaperLookupProcessor } from './papers.processor';
import { PapersService } from './papers.service';
import { AskService } from './ask/ask.service';
import { PaperChatsService } from './ask/chats.service';
import { ReadingService } from './reading/reading.service';
import {
  PAPER_INDEX_DEAD_QUEUE,
  PAPER_INDEX_QUEUE,
  PAPER_LOOKUP,
  PAPER_LOOKUP_QUEUE,
  PAPER_PDF_SOURCE,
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
      {
        // Indexing jobs that used all their tries, kept for a person to look
        // at; nothing consumes it (Retry on the paper queues a fresh job)
        name: PAPER_INDEX_DEAD_QUEUE,
        defaultJobOptions: { removeOnComplete: 1000, removeOnFail: 1000 },
      },
    ),
  ],
  controllers: [PapersController],
  providers: [
    PapersService,
    ReadingService,
    AskService,
    PaperChatsService,
    LibrarySearchService,
    PaperLookupProcessor,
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
export class PapersModule {}
