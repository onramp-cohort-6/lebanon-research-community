/**
 * How often search finds the right paper (task-111): PostgreSQL full-text and
 * pg_trgm against Meilisearch by keyword, by meaning, and both.
 *
 *   npm run search:quality
 *
 * For 40 real papers (search-quality.json) it searches four ways: words of the
 * title, the same with one typo, the first author with one typo, and the idea
 * in other words. It fills a temporary index with the catalog papers that have
 * a vector, so every method looks through the same papers, and deletes it
 * after. Needs MEILI_URL, a database with the scraper's papers
 * (npm run db:papers) and TEST_OWNER_DATABASE_URL, to add pg_trgm. The vectors
 * of the searches go through the cache table, so a second run calls no AI.
 */
import 'dotenv/config';
import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { Prisma, PrismaClient, PrismaPg } from '@repo/db';
import { EMBEDDING_MODEL } from '../src/ai/ai.constants';
import { AiModule } from '../src/ai/ai.module';
import { AiService } from '../src/ai/ai.service';
import { validateEnv } from '../src/config/env';
import { DatabaseModule } from '../src/database/database.module';
import type { PrismaService } from '../src/database/prisma.service';
import { MeiliClient } from '../src/search/meili.client';
import { normalize, queryHash } from '../src/search/query-embedding.service';
import { SearchDocumentsService } from '../src/search/search-documents.service';
import { SearchEngine, type SearchDocument } from '../src/search/search-engine';
import { PAPER_SEARCH_PROMPT_VERSION } from '../src/search/search.constants';
import { STOP_WORDS } from '../src/search/index-settings';

const TOP = 10;

/** The papers every method searches, so a difference is the method's own. */
const ELIGIBLE = Prisma.sql`p.lookup_status = 'FOUND'
  AND p.embedding IS NOT NULL AND p.embedding_model = ${EMBEDDING_MODEL}`;

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    DatabaseModule,
    AiModule,
  ],
})
class QualityModule {}

interface Target {
  id: string;
  key: string;
  title: string;
  author: string | null;
}
interface Search {
  kind: 'title' | 'typo' | 'author' | 'idea' | 'off-topic';
  q: string;
  right: Set<string>; // any of these ids is a hit
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.TEST_OWNER_DATABASE_URL,
  }),
});

/** Drops a middle letter of the longest word: "transformer" -> "transfrmer". */
function withTypo(text: string): string {
  const longest = text
    .split(' ')
    .reduce((a, b) => (b.length > a.length ? b : a), '');
  const at = Math.floor(longest.length / 2);
  return text.replace(longest, longest.slice(0, at) + longest.slice(at + 1));
}

/** The first four words of a title that say something. */
function titleWords(title: string): string {
  return title
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.includes(w.toLowerCase()))
    .slice(0, 4)
    .join(' ');
}

async function searches(): Promise<Search[]> {
  const { ideas } = JSON.parse(
    readFileSync(join(__dirname, 'search-quality.json'), 'utf8'),
  ) as { ideas: Record<string, string> };
  const keys = Object.keys(ideas);
  const targets = await prisma.$queryRaw<Target[]>`
    SELECT p.id::text AS id, coalesce(p.arxiv_id, p.doi) AS key, p.title,
           (SELECT a.name FROM paper_author a WHERE a.paper_id = p.id AND a.position = 0) AS author
      FROM paper p
     WHERE coalesce(p.arxiv_id, p.doi) = ANY(${keys}) AND ${ELIGIBLE}`;
  if (targets.length < keys.length) {
    console.log(
      `only ${targets.length} of ${keys.length} papers have a vector`,
    );
  }
  const by = await prisma.$queryRaw<{ name: string; id: string }[]>`
    SELECT a.name, a.paper_id::text AS id FROM paper_author a
     WHERE a.name = ANY(${targets.map((t) => t.author ?? '')})`;
  return targets.flatMap((t) => {
    const right = new Set([t.id]);
    const words = titleWords(t.title);
    const all: Search[] = [
      { kind: 'title', q: words, right },
      { kind: 'typo', q: withTypo(words), right },
      { kind: 'idea', q: ideas[t.key]!, right },
    ];
    if (t.author) {
      const theirs = by.filter((a) => a.name === t.author).map((a) => a.id);
      all.push({
        kind: 'author',
        q: withTypo(t.author),
        right: new Set(theirs),
      });
    }
    return all;
  });
}

/** Each text's vector, from the cache table or else from Gemini, then cached. */
async function vectorsOf(texts: string[]): Promise<Map<string, number[]>> {
  const vectors = new Map<string, number[]>();
  const missing: string[] = [];
  for (const text of new Set(texts.map(normalize))) {
    const [row] = await prisma.$queryRaw<{ embedding: string }[]>`
      SELECT embedding::text AS embedding FROM search_query_embedding
       WHERE query_hash = ${queryHash(text)} AND model = ${EMBEDDING_MODEL}`;
    if (row) vectors.set(text, JSON.parse(row.embedding) as number[]);
    else missing.push(text);
  }
  if (missing.length === 0) return vectors;
  const app = await NestFactory.createApplicationContext(QualityModule, {
    logger: ['error', 'warn'],
  });
  try {
    const ai = app.get(AiService); // meters every call in ai_run
    if (ai.embeddingModel !== EMBEDDING_MODEL) {
      throw new Error('Set GEMINI_API_KEY: fake vectors measure nothing');
    }
    for (let n = 0; n < missing.length; n += 90) {
      // The free tier takes 100 texts a minute
      if (n > 0) await new Promise((resolve) => setTimeout(resolve, 62_000));
      const batch = missing.slice(n, n + 90);
      const made = await ai.embed(
        {
          feature: 'SEMANTIC_SEARCH',
          promptVersion: PAPER_SEARCH_PROMPT_VERSION,
        },
        batch,
        'query',
      );
      for (const [i, text] of batch.entries()) {
        const vector = made[i]!;
        vectors.set(text, vector);
        await prisma.$executeRaw`
          INSERT INTO search_query_embedding (query_hash, model, embedding)
          VALUES (${queryHash(text)}, ${EMBEDDING_MODEL}, ${`[${vector.join(',')}]`}::vector)
          ON CONFLICT DO NOTHING`;
      }
    }
  } finally {
    await app.close();
  }
  return vectors;
}

async function* papersWithVector(): AsyncGenerator<SearchDocument[]> {
  const documents = new SearchDocumentsService(prisma as PrismaService);
  for await (const ids of documents.ids('PAPER', 500)) {
    const rows = await prisma.$queryRaw<{ id: string }[]>`
      SELECT p.id::text AS id FROM paper p
       WHERE p.id = ANY(${ids}::uuid[]) AND ${ELIGIBLE}`;
    yield await documents.byIds(
      'PAPER',
      rows.map((row) => row.id),
    );
  }
}

const OFF_TOPIC = [
  'best pizza recipe in Beirut',
  'football world cup winners',
  'how to repair a car engine',
  'cheap flights to Paris',
  'symptoms of a vitamin deficiency',
  'history of the Ottoman empire',
  'growing tomatoes on a balcony',
  'guitar chords for beginners',
];

async function main() {
  const client = new MeiliClient(
    process.env.MEILI_URL ?? '',
    process.env.MEILI_API_KEY ?? '',
  );
  const engine = new SearchEngine(client, 'quality', 10_000);
  const list = await searches();
  const vectors = await vectorsOf([...list.map((s) => s.q), ...OFF_TOPIC]);
  await prisma.$executeRaw`CREATE EXTENSION IF NOT EXISTS pg_trgm`;
  const count = await engine.replace('PAPER', papersWithVector());
  console.log(`${list.length} searches in ${count} papers\n`);

  const meili = async (body: object) => {
    const { hits } = await client.request<{
      hits: { id: string; _rankingScore: number }[];
    }>('POST', `/indexes/${engine.indexName('PAPER')}/search`, {
      attributesToRetrieve: ['id'],
      showRankingScore: true,
      matchingStrategy: 'all',
      limit: TOP,
      ...body,
    });
    return hits;
  };
  const ids = (rows: { id: string }[]) => rows.map((row) => row.id);
  const methods: Record<string, (q: string) => Promise<string[]>> = {
    'PostgreSQL full-text': async (q) =>
      ids(
        await prisma.$queryRaw<{ id: string }[]>`
          SELECT p.id::text AS id FROM paper p, websearch_to_tsquery('english', ${q}) s
           WHERE p.search_text @@ s AND ${ELIGIBLE}
           ORDER BY ts_rank(p.search_text, s) DESC, p.id DESC LIMIT ${TOP}`,
      ),
    // The closest titles and author names by shared groups of three letters
    'PostgreSQL pg_trgm': async (q) =>
      ids(
        await prisma.$queryRaw<{ id: string }[]>`
          SELECT p.id::text AS id FROM paper p
           WHERE ${ELIGIBLE}
           ORDER BY greatest(word_similarity(${q}, p.title),
             (SELECT max(word_similarity(${q}, a.name)) FROM paper_author a WHERE a.paper_id = p.id)) DESC,
             p.id DESC LIMIT ${TOP}`,
      ),
    'Meilisearch, keyword': async (q) => ids(await meili({ q })),
    'Meilisearch, meaning': async (q) =>
      ids(
        await meili({
          vector: vectors.get(normalize(q)),
          hybrid: { embedder: 'paper', semanticRatio: 1 },
        }),
      ),
    'Meilisearch, its own mix': async (q) =>
      ids(
        await meili({
          q,
          vector: vectors.get(normalize(q)),
          hybrid: { embedder: 'paper', semanticRatio: 0.5 },
        }),
      ),
    'Both (what the app does)': async (q) => {
      const found = await engine.search({
        kind: 'PAPER',
        q,
        limit: TOP,
        vector: vectors.get(normalize(q)),
      });
      // No answer is not a wrong answer
      if (!found) throw new Error('Meilisearch did not answer: run it again');
      return found.ids;
    },
  };

  const kinds = ['title', 'typo', 'author', 'idea'] as const;
  console.log(
    `| Right paper in the first ${TOP} (and first) | ${kinds.join(' | ')} |`,
  );
  console.log(`| :-- |${' --: |'.repeat(kinds.length)}`);
  for (const [name, run] of Object.entries(methods)) {
    const cells: string[] = [];
    for (const kind of kinds) {
      const mine = list.filter((s) => s.kind === kind);
      let found = 0;
      let first = 0;
      for (const s of mine) {
        const place = (await run(s.q)).findIndex((id) => s.right.has(id));
        if (place >= 0) found++;
        if (place === 0) first++;
      }
      const percent = (n: number) => `${Math.round((100 * n) / mine.length)}%`;
      cells.push(`${percent(found)} (${percent(first)})`);
    }
    console.log(`| ${name} | ${cells.join(' | ')} |`);
  }

  // What the cut-off for weak matches is chosen from
  const score = async (q: string, right?: Set<string>) => {
    const hits = await meili({
      vector: vectors.get(normalize(q)),
      hybrid: { embedder: 'paper', semanticRatio: 1 },
      limit: 50,
    });
    return right
      ? hits.find((hit) => right.has(hit.id))?._rankingScore
      : hits[0]?._rankingScore;
  };
  const show = (values: (number | undefined)[]) => {
    const scores = values.filter((v) => v !== undefined);
    const missing = values.length - scores.length;
    return (
      scores
        .sort((a, b) => a - b)
        .map((v) => v.toFixed(3))
        .join(' ') + (missing ? ` (${missing} not in the first 50)` : '')
    );
  };
  const right: (number | undefined)[] = [];
  for (const s of list.filter(({ kind }) => kind === 'idea')) {
    right.push(await score(s.q, s.right));
  }
  const off: (number | undefined)[] = [];
  for (const q of OFF_TOPIC) off.push(await score(q));
  console.log(`\nscore of the right paper, by idea: ${show(right)}`);
  console.log(`best score of an off-topic search: ${show(off)}`);
  await client.write('DELETE', `/indexes/${engine.indexName('PAPER')}`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
