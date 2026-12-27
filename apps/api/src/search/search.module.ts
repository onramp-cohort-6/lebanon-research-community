import {
  Global,
  Inject,
  Logger,
  Module,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { BullModule, InjectQueue } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { MeiliClient } from './meili.client';
import { SearchDocumentsService } from './search-documents.service';
import { SearchEngine } from './search-engine';
import { SearchIndexService } from './search-index.service';
import { SearchEmbedProcessor, SearchProcessor } from './search.processor';
import { PaperEmbeddingService } from './paper-embedding.service';
import { QueryEmbeddingService } from './query-embedding.service';
import { AuthModule } from '../auth/auth.module';
import {
  EMBED_EVERY_MS,
  SEARCH_EMBED_QUEUE,
  SEARCH_ENGINE,
  SEARCH_JOBS,
  SEARCH_QUEUE,
  SYNC_EVERY_MS,
} from './search.constants';

/**
 * Tests get no engine, so a fixture is found the moment it is written; the
 * public search tests put their own in place.
 */
export function chooseSearchEngine(config: ConfigService): SearchEngine | null {
  if (config.get<string>('NODE_ENV') === 'test') return null;
  const url = config.get<string>('MEILI_URL');
  const logger = new Logger('SearchModule');
  if (!url) {
    logger.warn('public search: PostgreSQL only (MEILI_URL is not set)');
    return null;
  }
  logger.log('public search: Meilisearch, with PostgreSQL as the fallback');
  return new SearchEngine(
    new MeiliClient(url, config.get<string>('MEILI_API_KEY') ?? ''),
  );
}

@Global()
@Module({
  imports: [
    AuthModule,
    ConfigModule,
    BullModule.registerQueue(
      {
        name: SEARCH_QUEUE,
        defaultJobOptions: { removeOnComplete: 100, removeOnFail: 100 },
      },
      {
        name: SEARCH_EMBED_QUEUE,
        defaultJobOptions: { removeOnComplete: 100, removeOnFail: 100 },
      },
    ),
  ],
  providers: [
    {
      provide: SEARCH_ENGINE,
      useFactory: chooseSearchEngine,
      inject: [ConfigService],
    },
    SearchDocumentsService,
    SearchIndexService,
    SearchProcessor,
    PaperEmbeddingService,
    QueryEmbeddingService,
    SearchEmbedProcessor,
  ],
  exports: [SEARCH_ENGINE, QueryEmbeddingService],
})
export class SearchModule implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(SEARCH_QUEUE) private readonly queue: Queue,
    @InjectQueue(SEARCH_EMBED_QUEUE) private readonly embedQueue: Queue,
    @Inject(SEARCH_ENGINE) private readonly engine: SearchEngine | null,
    private readonly config: ConfigService,
    private readonly processor: SearchProcessor,
    private readonly embedProcessor: SearchEmbedProcessor,
  ) {}

  async onApplicationBootstrap() {
    const test = this.config.get<string>('NODE_ENV') === 'test';
    if (test && !this.engine) return;
    // One job at a time across every API instance (SearchIndexService)
    await this.queue.setGlobalConcurrency(1);
    if (this.engine) {
      await this.queue.upsertJobScheduler(
        'search-sync',
        { every: SYNC_EVERY_MS },
        { name: SEARCH_JOBS.SYNC },
      );
    } else {
      await this.queue.removeJobScheduler('search-sync');
    }
    await this.queue.upsertJobScheduler(
      'search-nightly',
      { pattern: '30 3 * * *', tz: 'Asia/Beirut' }, // after the nightly rankings
      { name: SEARCH_JOBS.NIGHTLY },
    );
    void this.processor.worker.run();

    // Not in tests: every waiting paper in the database would get a fake vector
    if (test) return;
    await this.embedQueue.setGlobalConcurrency(1);
    await this.embedQueue.upsertJobScheduler('search-embed', {
      every: EMBED_EVERY_MS,
    });
    void this.embedProcessor.worker.run();
  }
}
