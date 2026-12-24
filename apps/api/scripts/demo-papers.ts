/**
 * Builds the demo papers the seed loads (task-29), with the app's own code, so
 * a seeded paper reads and searches like one a member added.
 *
 *   npm run demo:papers -- extract [--from <folder>]   licence, details, text, chunks
 *   npm run demo:papers -- embed                       vectors (needs GEMINI_API_KEY)
 *
 * `extract` refuses a paper whose arXiv page does not show CC BY 4.0 or CC0:
 * this repo is public. `--from` reads <id>v<version>.pdf from a folder instead
 * of downloading. `embed` calls the model once for all papers through
 * AiService, which meters it, and refuses the fake provider: vectors that are
 * not from EMBEDDING_MODEL would never match a real question. Run it again
 * after `extract` or a change of model, chunking or papers.
 */
import 'reflect-metadata';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Logger, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { EMBEDDING_DIMENSIONS, EMBEDDING_MODEL } from '../src/ai/ai.constants';
import { AiModule } from '../src/ai/ai.module';
import { AiService } from '../src/ai/ai.service';
import { validateEnv } from '../src/config/env';
import { DatabaseModule } from '../src/database/database.module';
import { HttpPaperPdfSource } from '../src/papers/indexing/paper-pdf-source';
import { chunkSections, toSections } from '../src/papers/indexing/paper-text';
import { readPdf } from '../src/papers/indexing/pdf-text';
import { HttpPaperLookup } from '../src/papers/paper-lookup';
import {
  INDEX_PROMPT_VERSION,
  LOOKUP_USER_AGENT,
} from '../src/papers/papers.constants';
import {
  encodeVector,
  textsHash,
  type DemoPaper,
  type DemoVectors,
} from '../../../packages/database/prisma/seeders/demoPaperFiles';

const logger = new Logger('demo-papers');
const OUT = resolve(
  __dirname,
  '../../../packages/database/prisma/seeders/papers',
);

// The exact version is pinned, so the text cannot change under the seed
const PAPERS = [
  { arxivId: '2201.11903', version: 6 },
  { arxivId: '2403.18350', version: 2 },
  { arxivId: '2106.02118', version: 2 },
  { arxivId: '2410.12850', version: 1 },
];

// The only licences that let a public repo carry the full text as it is used here
const LICENCES: Record<string, string> = {
  'creativecommons.org/licenses/by/4.0': 'CC BY 4.0',
  'creativecommons.org/publicdomain/zero/1.0': 'CC0 1.0',
};

const jsonFile = (arxivId: string) => join(OUT, `${arxivId}.json`);
const vectorsFile = (arxivId: string) => join(OUT, `${arxivId}.vectors.json`);
const write = (path: string, data: unknown) => {
  const text = `${JSON.stringify(data, null, 2)}\n`;
  writeFileSync(path, text);
  logger.log(`wrote ${path}: ${Math.round(text.length / 1024)} KB`);
};

/** The licence arXiv's own page links for this version; throws on any other. */
async function licenceOf(url: string) {
  const started = Date.now();
  const res = await fetch(url, {
    headers: { 'User-Agent': LOOKUP_USER_AGENT },
    signal: AbortSignal.timeout(60_000),
  });
  const page = await res.text();
  logger.log(
    `GET ${url}: ${res.status}, ${page.length} bytes, ${Date.now() - started} ms`,
  );
  if (!res.ok) throw new Error(`${url} answered HTTP ${res.status}`);
  const link = /abs-license"><a href="([^"]+)"/.exec(page)?.[1];
  const key = link?.replace(/^https?:\/\//, '').replace(/\/$/, '') ?? '';
  const name = LICENCES[key];
  if (!name) {
    throw new Error(`${url}: licence ${link ?? 'not found'} is not allowed`);
  }
  return { name, url: `https://${key}/` };
}

async function extract(from: string | undefined) {
  mkdirSync(OUT, { recursive: true });
  const lookup = new HttpPaperLookup();
  const source = new HttpPaperPdfSource();
  for (const { arxivId, version } of PAPERS) {
    const started = Date.now();
    const id = `${arxivId}v${version}`;
    const sourceUrl = `https://arxiv.org/abs/${id}`;
    const licence = await licenceOf(sourceUrl);
    const details = await lookup.lookup({ kind: 'ARXIV', value: arxivId });
    if (!details) throw new Error(`arXiv has no details for ${arxivId}`);
    const bytes = from
      ? new Uint8Array(readFileSync(join(from, `${id}.pdf`)))
      : await source.arxivPdf(id);
    const sections = toSections((await readPdf(bytes)).pages);
    const chunks = chunkSections(sections);
    if (chunks.length === 0) throw new Error(`${id} has no text to index`);
    write(jsonFile(arxivId), {
      arxivId,
      version,
      sourceUrl,
      licence,
      pdfSha256: createHash('sha256').update(bytes).digest('hex'),
      ...details,
      sections,
      chunks,
    } satisfies DemoPaper);
    logger.log(
      `${id}: ${licence.name}, ${sections.length} sections, ${chunks.length} chunks, ${Date.now() - started} ms`,
    );
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({ validate: validateEnv }),
    DatabaseModule,
    AiModule,
  ],
})
class EmbedModule {}

async function embed() {
  const app = await NestFactory.createApplicationContext(EmbedModule);
  try {
    // Only whether it is set: never its value
    if (!app.get(ConfigService).get<string>('GEMINI_API_KEY')) {
      throw new Error(
        'GEMINI_API_KEY is not set in apps/api/.env: no vectors written. The fake provider is refused on purpose.',
      );
    }
    const papers = PAPERS.map(({ arxivId }) => {
      if (!existsSync(jsonFile(arxivId))) {
        throw new Error(`Run extract first: ${arxivId} has no text yet`);
      }
      return JSON.parse(readFileSync(jsonFile(arxivId), 'utf8')) as DemoPaper;
    });
    // One call for every paper's chunks (AGENTS.md, batch to save cost)
    const texts = papers.flatMap((p) => p.chunks.map((c) => c.text));
    const vectors = await app
      .get(AiService)
      .embed(
        { feature: 'PAPER_INDEX', promptVersion: INDEX_PROMPT_VERSION },
        texts,
        'document',
      );
    let at = 0;
    for (const paper of papers) {
      const own = vectors.slice(at, (at += paper.chunks.length));
      write(vectorsFile(paper.arxivId), {
        model: EMBEDDING_MODEL,
        dimensions: EMBEDDING_DIMENSIONS,
        textsSha256: textsHash(paper.chunks),
        vectors: own.map(encodeVector),
      } satisfies DemoVectors);
    }
    logger.log(`embedded ${texts.length} chunks of ${papers.length} papers`);
  } finally {
    await app.close();
  }
}

async function main() {
  const [command, flag, folder] = process.argv.slice(2);
  if (command === 'extract' && (!flag || (flag === '--from' && folder))) {
    await extract(folder);
  } else if (command === 'embed' && !flag) {
    await embed();
  } else {
    throw new Error('Usage: demo:papers -- extract [--from <folder>] | embed');
  }
}

main().catch((error: unknown) => {
  logger.error(error instanceof Error ? error.stack : String(error));
  process.exitCode = 1;
});
