import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@repo/db';
import { AiProviderError } from '../ai/ai-provider';
import { AiService } from '../ai/ai.service';
import { PrismaService } from '../database/prisma.service';
import {
  EMBED_BATCH,
  MAX_EMBED_CHARACTERS,
  PAPER_EMBED_PROMPT_VERSION,
} from './search.constants';

interface PendingPaper {
  id: string;
  title: string;
  abstract: string;
}

/**
 * Gives every public paper the vector of its title and abstract (task-111).
 * Papers are found by an empty embedding_model, which a changed text empties
 * again, so nothing has to ask for one. The outbox then sends it to the index.
 */
@Injectable()
export class PaperEmbeddingService {
  private readonly logger = new Logger(PaperEmbeddingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly config: ConfigService,
  ) {}

  /** Embeds all that wait, or only `ids`. Returns how many got a vector. */
  async embedPending(ids?: string[]): Promise<number> {
    // The fake provider's vectors mean nothing and would stay in the catalog
    if (
      this.ai.embeddingModel.startsWith('fake') &&
      this.config.get<string>('NODE_ENV') !== 'test'
    ) {
      return 0;
    }
    let embedded = 0;
    for (;;) {
      const papers = await this.prisma.$queryRaw<PendingPaper[]>`
        SELECT id::text AS id, title, abstract FROM paper
         WHERE embedding_model IS NULL AND lookup_status = 'FOUND'
           AND type IS DISTINCT FROM 'OTHER'
           ${ids ? Prisma.sql`AND id = ANY(${ids}::uuid[])` : Prisma.empty}
         ORDER BY id LIMIT ${EMBED_BATCH}`;
      if (papers.length === 0) break;
      try {
        embedded += await this.embed(papers);
      } catch (error) {
        if (
          error instanceof AiProviderError &&
          error.status === 'RATE_LIMITED'
        ) {
          // Normal after a big import: the next run goes on from here
          this.logger.log('the AI limit is reached: the rest waits a minute');
          break;
        }
        throw error;
      }
      if (papers.length < EMBED_BATCH) break;
    }
    if (embedded > 0) this.logger.log(`embedded ${embedded} papers`);
    return embedded;
  }

  private async embed(papers: PendingPaper[]): Promise<number> {
    let vectors: (number[] | null)[];
    try {
      vectors = await this.ai.embed(
        {
          feature: 'PAPER_EMBED',
          promptVersion: PAPER_EMBED_PROMPT_VERSION,
        },
        papers.map(textOf),
        'document',
      );
    } catch (error) {
      if (!(error instanceof AiProviderError) || error.status !== 'REFUSED') {
        throw error;
      }
      // One refused text fails the whole request: find it, and mark it as
      // tried, or it would hold up every paper after it for good
      if (papers.length === 1) {
        this.logger.warn(`the model refused paper ${papers[0]!.id}`);
        vectors = [null];
      } else {
        let embedded = 0;
        for (const paper of papers) embedded += await this.embed([paper]);
        return embedded;
      }
    }
    // Not if its text changed meanwhile: it then waits for the next run
    const saved = await this.prisma.$queryRaw<{ embedded: boolean }[]>`
      UPDATE paper p
         SET embedding = v.embedding::vector, embedding_model = ${this.ai.embeddingModel}
        FROM unnest(${papers.map((p) => p.id)}::uuid[],
                    ${vectors.map((v) => v && `[${v.join(',')}]`)}::text[],
                    ${papers.map(hashOf)}::text[]) AS v(id, embedding, hash)
       WHERE p.id = v.id AND p.embedding_model IS NULL
         AND md5(p.title || chr(10) || p.abstract) = v.hash
      RETURNING p.embedding IS NOT NULL AS embedded`;
    return saved.filter((row) => row.embedded).length;
  }
}

/**
 * The model reads a document as "title: ... | text: ...". Naming the title found
 * more papers by their idea than plain text did (ARCHITECTURE.md, "Measured:
 * quality"). The API's own title field is one per request, not one per paper.
 */
function textOf({ title, abstract }: PendingPaper): string {
  return `title: ${title} | text: ${abstract || title}`.slice(
    0,
    MAX_EMBED_CHARACTERS,
  );
}

function hashOf({ title, abstract }: PendingPaper): string {
  return createHash('md5').update(`${title}\n${abstract}`).digest('hex');
}
