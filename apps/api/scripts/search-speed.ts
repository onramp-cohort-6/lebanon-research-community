/**
 * How fast public paper search is with many papers (task-111): the catalog
 * service as the API runs it, cards included, with PostgreSQL and with
 * Meilisearch, for 1 and 20 people at once. HTTP is not included.
 *
 *   npm run search:speed -- 100000 20000     papers, and how many get a vector
 *   ... --same-index                         measure again without rebuilding
 *
 * It fills the database with made-up papers, so DATABASE_URL and
 * TEST_OWNER_DATABASE_URL must name one that ends in "_speed": a copy of a
 * database with the scraper's papers, whose sentences and vectors it mixes
 * (docs/search-plan.md). Generated text measures speed, never quality.
 */
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { PrismaClient, PrismaPg } from '@repo/db';
import { CatalogService } from '../src/catalog/catalog.service';
import { PrismaService } from '../src/database/prisma.service';
import { MeiliClient } from '../src/search/meili.client';
import type { QueryEmbeddingService } from '../src/search/query-embedding.service';
import { SearchDocumentsService } from '../src/search/search-documents.service';
import { engineCanAnswer } from '../src/search/search-text';
import { SearchEngine, type SearchRequest } from '../src/search/search-engine';

const BATCH = 2_000;
const VENUE = 'search-speed'; // marks a made-up paper

for (const name of ['DATABASE_URL', 'TEST_OWNER_DATABASE_URL']) {
  if (!process.env[name]?.split('?')[0]!.endsWith('_speed')) {
    throw new Error(`${name} must name a database that ends in "_speed"`);
  }
}
const owner = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.TEST_OWNER_DATABASE_URL,
  }),
});

const pick = <T>(from: T[]): T =>
  from[Math.floor(Math.random() * from.length)]!;

/** `size` neighbouring words of a random text, so real phrases stay whole. */
function piece(texts: string[][], size: number): string {
  const words = pick(texts);
  const start = Math.floor(Math.random() * Math.max(1, words.length - size));
  return words.slice(start, start + size).join(' ');
}

async function fill(papers: number, vectors: number): Promise<void> {
  const have = await owner.paper.count({ where: { venue: VENUE } });
  const real = await owner.paper.findMany({
    where: { abstract: { not: '' }, NOT: { venue: VENUE } },
    select: {
      title: true,
      abstract: true,
      authors: { select: { name: true } },
    },
  });
  const titles = real.map((p) => p.title.split(' '));
  const abstracts = real.map((p) => p.abstract.split(' '));
  const names = real.flatMap((p) => p.authors.map((a) => a.name.split(' ')));
  try {
    // The new index is built from the tables, not from the outbox
    await owner.$executeRaw`ALTER TABLE paper DISABLE TRIGGER USER`;
    await owner.$executeRaw`ALTER TABLE paper_author DISABLE TRIGGER USER`;
    for (let n = have; n < papers; n += BATCH) {
      const rows = Array.from({ length: Math.min(BATCH, papers - n) }, () => {
        const id = randomUUID();
        return {
          id,
          title: `${piece(titles, 5)} ${piece(titles, 4)}`.slice(0, 500),
          abstract: Array.from({ length: 10 }, () => piece(abstracts, 12)).join(
            ' ',
          ),
          venue: VENUE,
          year: 1990 + Math.floor(Math.random() * 37),
          doi: `10.5555/speed-${id}`,
          citationCount: Math.floor(Math.random() ** 4 * 2_000),
          lookupStatus: 'FOUND',
        };
      });
      await owner.paper.createMany({ data: rows });
      await owner.paperAuthor.createMany({
        data: rows.flatMap(({ id }) =>
          [0, 1, 2].map((position) => ({
            paperId: id,
            position,
            name: `${pick(names)[0]} ${pick(names).at(-1)}`,
          })),
        ),
      });
    }
    // A real vector moved a little, so there are groups of near papers as in life
    await owner.$executeRaw`
    WITH base AS (
      SELECT row_number() OVER () - 1 AS n, embedding, embedding_model FROM paper
       WHERE embedding IS NOT NULL AND venue IS DISTINCT FROM ${VENUE}
    ), noise AS (
      SELECT g AS n, l2_normalize(array_agg(random() - 0.5)::vector(1536)) AS v
        FROM generate_series(0, 499) g, generate_series(1, 1536)
       GROUP BY g
    ), mine AS (
      SELECT id, row_number() OVER () AS n FROM (
        SELECT id FROM paper WHERE venue = ${VENUE} ORDER BY id LIMIT ${vectors}) x
    )
    UPDATE paper p
       SET embedding = l2_normalize(base.embedding + l2_normalize(noise.v)),
           embedding_model = base.embedding_model
      FROM mine, base, noise
     WHERE p.id = mine.id AND p.embedding IS NULL
       AND base.n = mine.n % (SELECT count(*) FROM base)
       AND noise.n = (mine.n / (SELECT count(*) FROM base)) % 500`;
  } finally {
    // Each on its own, and without hiding an error of the filling above
    for (const table of ['paper', 'paper_author']) {
      await owner
        .$executeRawUnsafe(`ALTER TABLE ${table} ENABLE TRIGGER USER`)
        .catch((error: unknown) => {
          console.error(`The triggers of ${table} are still disabled:`, error);
          process.exitCode = 1;
        });
    }
  }
  await owner.$executeRawUnsafe('VACUUM ANALYZE paper, paper_author');
}

/** Milliseconds of each call, with `users` making one after another. */
async function timed(
  users: number,
  list: string[],
  run: (q: string) => Promise<unknown>,
): Promise<string> {
  const times: number[] = [];
  let next = 0;
  let failed = 0;
  await Promise.all(
    Array.from({ length: users }, async () => {
      while (next < list.length) {
        const q = list[next++]!;
        const start = performance.now();
        // A request that gets no database connection in time is a result too
        await run(q).catch(() => failed++);
        times.push(performance.now() - start);
      }
    }),
  );
  times.sort((a, b) => a - b);
  const at = (share: number) =>
    Math.round(times[Math.floor((times.length - 1) * share)]!);
  const lost = failed ? `, ${failed} of ${list.length} failed` : '';
  return `${at(0.5)} / ${at(0.95)}${lost}`;
}

async function main() {
  const [papers = 100_000, vectors = 20_000] = process.argv
    .slice(2)
    .map(Number);
  const prisma = new PrismaService();
  const client = new MeiliClient(
    process.env.MEILI_URL ?? '',
    process.env.MEILI_API_KEY ?? '',
  );
  // Slow answers must be measured, not replaced by PostgreSQL's
  const engine = new SearchEngine(client, 'speed', 60_000);
  // The catalog would answer from PostgreSQL instead: that time is not
  // Meilisearch's, so such a search counts as failed
  const strict = {
    available: true,
    search: async (request: SearchRequest) => {
      const found = await engine.search(request);
      if (!found) throw new Error('Meilisearch did not answer');
      return found;
    },
  } as unknown as SearchEngine;
  try {
    let start = Date.now();
    if (!process.argv.includes('--same-index')) {
      await fill(papers, vectors);
      console.log(`filled in ${Math.round((Date.now() - start) / 1000)} s`);
      start = Date.now();
      const documents = new SearchDocumentsService(prisma);
      const count = await engine.replace(
        'PAPER',
        documents.all('PAPER', 1_000),
      );
      console.log(
        `indexed ${count} papers in ${Math.round((Date.now() - start) / 1000)} s`,
      );
    }

    const real = await owner.paper.findMany({
      where: { embeddingModel: { not: null }, NOT: { venue: VENUE } },
      select: { id: true, title: true },
      take: 100,
    });
    const three = real
      .map((p) =>
        p.title
          .replace(/[^\p{L}\p{N}\s]/gu, ' ')
          .split(/\s+/)
          .filter((w) => w.length > 3)
          .slice(0, 3)
          .join(' '),
      )
      // PostgreSQL would answer the others
      .filter(engineCanAnswer);
    const common = ['language', 'models', 'learning', 'data', 'training'];
    const broad = Array.from({ length: 20 }, (_, n) => common[n % 5]!);
    const [{ v: vector } = { v: '[]' }] = await owner.$queryRaw<
      { v: string }[]
    >`SELECT embedding::text AS v FROM paper WHERE embedding IS NOT NULL LIMIT 1`;
    const cached = {
      vectorOf: () => Promise.resolve(JSON.parse(vector) as number[]),
    } as unknown as QueryEmbeddingService;
    const user = randomUUID();
    const postgres = new CatalogService(prisma, null, cached);
    const meili = new CatalogService(prisma, strict, cached);
    const methods: [string, (q: string) => Promise<unknown>][] = [
      ['PostgreSQL full-text', (q) => postgres.list(user, { q })],
      ['Meilisearch, keyword', (q) => meili.list(user, { q })],
      ['Meilisearch, both', (q) => meili.list(user, { q, meaning: true })],
    ];
    console.log(
      '\n| Median / 95th percentile, ms | first time, 1 user | three words, 1 user | three words, 20 users | a common word, 1 user | a common word, 20 users |',
    );
    console.log('| :-- | --: | --: | --: | --: | --: |');
    for (const [name, run] of methods) {
      // Both read from memory, not from disk, once they have seen a search
      const first = await timed(1, [...common, ...three], run);
      const cells = [
        first,
        await timed(1, three, run),
        await timed(20, three, run),
        await timed(1, broad, run),
        await timed(20, broad, run),
      ];
      console.log(`| ${name} | ${cells.join(' | ')} |`);
    }
    const [size] = await owner.$queryRaw<{ table: string; index: string }[]>`
      SELECT pg_size_pretty(pg_total_relation_size('paper')) AS "table",
             pg_size_pretty(pg_relation_size('paper_search_text_idx')) AS "index"`;
    console.log('\nPostgreSQL paper table and its search index:', size);
  } finally {
    await prisma.$disconnect();
    await owner.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
