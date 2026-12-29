/**
 * Refills the search indexes from PostgreSQL (task-111), while the old ones
 * keep answering:
 *
 *   npm run search:rebuild              all four
 *   npm run search:rebuild -- PAPER     one of PAPER, PERSON, CLUB, INSTITUTION
 *
 * Only needed after Meilisearch lost data, or to try it: a missing index is
 * built when the API starts, and the nightly check repairs differences. The
 * running API does the work, in the same queue as the updates, so an old copy
 * can never overwrite a new one.
 */
import 'dotenv/config';
import { Queue, QueueEvents } from 'bullmq';
import {
  SEARCH_JOBS,
  SEARCH_KINDS,
  SEARCH_QUEUE,
  type SearchKind,
} from '../src/search/search.constants';

async function main() {
  const asked = process.argv.slice(2) as SearchKind[];
  const unknown = asked.filter((kind) => !SEARCH_KINDS.includes(kind));
  if (unknown.length > 0) {
    throw new Error(
      `Unknown: ${unknown.join(', ')}. Use ${SEARCH_KINDS.join(', ')}`,
    );
  }
  const connection = { url: process.env.REDIS_URL };
  const queue = new Queue(SEARCH_QUEUE, { connection });
  const events = new QueueEvents(SEARCH_QUEUE, { connection });
  try {
    if ((await queue.getWorkersCount()) === 0) {
      throw new Error('Start the API first (npm run dev): it does the work');
    }
    await events.waitUntilReady();
    for (const kind of asked.length > 0 ? asked : SEARCH_KINDS) {
      const job = await queue.add(SEARCH_JOBS.REBUILD, { kind });
      const count = (await job.waitUntilFinished(events)) as number;
      console.log(`${kind}: ${count} documents`);
    }
  } finally {
    await events.close();
    await queue.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
