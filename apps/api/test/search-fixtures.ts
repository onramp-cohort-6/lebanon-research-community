import { getSharedConfigToken } from '@nestjs/bullmq';
import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import type { App } from 'supertest/types';
import type { PrismaClient } from '@repo/db';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { MeiliClient } from '../src/search/meili.client';
import { SearchEngine } from '../src/search/search-engine';
import { SEARCH_ENGINE } from '../src/search/search.constants';

const url = process.env.MEILI_URL ?? '';
const masterKey = process.env.MEILI_API_KEY ?? '';

/** Every right the API's key needs in production (docs/search-plan.md). */
const KEY_ACTIONS = [
  'search',
  'documents.*',
  'indexes.*',
  'settings.*',
  'tasks.get',
];

/**
 * A key limited to indexes that start with `prefix`, as in production: a call
 * the API makes without the right to it fails these tests.
 */
export async function limitedEngine(prefix: string) {
  if (!url) throw new Error('MEILI_URL is not set (see apps/api/.env.example)');
  const admin = new MeiliClient(url, masterKey);
  const { key } = await admin.request<{ key: string }>('POST', '/keys', {
    actions: KEY_ACTIONS,
    indexes: [`${prefix}_*`],
    expiresAt: null,
  });
  const client = new MeiliClient(url, key);
  return {
    client,
    // A busy computer must not turn these into tests of the PostgreSQL fallback
    engine: new SearchEngine(client, prefix, 10_000),
    async cleanUp() {
      const { results } = await admin.request<{ results: { uid: string }[] }>(
        'GET',
        '/indexes?limit=1000',
      );
      for (const { uid } of results) {
        if (uid.startsWith(`${prefix}_`)) {
          await admin.write('DELETE', `/indexes/${uid}`);
        }
      }
      await admin.request('DELETE', `/keys/${key}`);
    },
  };
}

/**
 * The app with Meilisearch on, and its jobs under their own Redis prefix: the
 * search worker runs here and nowhere else. Stop `npm run dev` on the same
 * database first, or its worker takes some of the changes these tests wait for.
 */
export async function searchApp(
  prefix: string,
  engine: SearchEngine,
  configure: (builder: TestingModuleBuilder) => TestingModuleBuilder = (b) => b,
): Promise<INestApplication<App>> {
  const moduleRef = await configure(
    Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SEARCH_ENGINE)
      .useValue(engine)
      .overrideProvider(getSharedConfigToken())
      .useValue({ connection: { url: process.env.REDIS_URL }, prefix }),
  ).compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>();
  setupApp(app);
  await app.init();
  return app;
}

/** Waits until Meilisearch holds everything written so far. */
export async function indexed(prisma: PrismaClient): Promise<void> {
  const last = await prisma.searchOutbox.findFirst({ orderBy: { id: 'desc' } });
  if (!last) return;
  const deadline = Date.now() + 45_000;
  // Rows go only once Meilisearch applied them
  while (
    (await prisma.searchOutbox.count({ where: { id: { lte: last.id } } })) > 0
  ) {
    if (Date.now() > deadline) throw new Error('The outbox was not emptied');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}
