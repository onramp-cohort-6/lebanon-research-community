import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { AiService } from '../ai/ai.service';
import { AI_RATE_LIMIT } from '../auth/rate-limit.constants';
import { RateLimitService } from '../auth/rate-limit.service';
import { PrismaService } from '../database/prisma.service';
import {
  PAPER_SEARCH_PROMPT_VERSION,
  QUERY_CACHE_DAYS,
  QUERY_VECTOR_TIMEOUT_MS,
} from './search.constants';

/**
 * The vector of a search text, from the cache table when anyone searched it
 * before (task-111). The cache is in PostgreSQL, not Redis: it outlives a
 * restart, and takes no memory from the job queues. A vector never goes stale,
 * because the key holds the model.
 */
@Injectable()
export class QueryEmbeddingService {
  private readonly logger = new Logger(QueryEmbeddingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly rateLimit: RateLimitService,
  ) {}

  /**
   * Null when there is none in time: the AI is slow, down, or this person made
   * too many new searches. The search then goes on by keyword. Never throws.
   */
  async vectorOf(userId: string, text: string): Promise<number[] | null> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`no vector in ${QUERY_VECTOR_TIMEOUT_MS} ms`)),
        QUERY_VECTOR_TIMEOUT_MS,
      );
    });
    // The limit covers the cache and the rate limiter too: either can hang
    const found = this.find(userId, normalize(text));
    // Too late for this search, but it still fills the cache for the next
    found.catch(() => undefined);
    try {
      return await Promise.race([found, timeout]);
    } catch (error) {
      this.logger.warn(`search by keyword only: ${String(error)}`);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  private async find(userId: string, text: string): Promise<number[]> {
    const hash = queryHash(text);
    const cached = await this.cached(hash);
    if (cached) return cached;
    await this.rateLimit.consume(
      `search-meaning:${userId}`,
      AI_RATE_LIMIT.limit,
      AI_RATE_LIMIT.windowSeconds,
    );
    return this.make(userId, text, hash);
  }

  private async cached(hash: Buffer): Promise<number[] | null> {
    const [row] = await this.prisma.$queryRaw<
      { embedding: string; old: boolean }[]
    >`
      SELECT embedding::text AS embedding,
             last_used_at < now() - interval '1 day' AS old
        FROM search_query_embedding
       WHERE query_hash = ${hash} AND model = ${this.ai.embeddingModel}`;
    if (!row) return null;
    if (row.old) {
      await this.prisma.$executeRaw`
        UPDATE search_query_embedding SET last_used_at = now()
         WHERE query_hash = ${hash} AND model = ${this.ai.embeddingModel}`;
    }
    return JSON.parse(row.embedding) as number[];
  }

  private async make(
    userId: string,
    text: string,
    hash: Buffer,
  ): Promise<number[]> {
    const [vector] = await this.ai.embed(
      {
        feature: 'SEMANTIC_SEARCH',
        promptVersion: PAPER_SEARCH_PROMPT_VERSION,
        userId,
      },
      [text],
      'query',
    );
    // Two people may search the same new text at once: the first row stays
    await this.prisma.$executeRaw`
      INSERT INTO search_query_embedding (query_hash, model, embedding)
      VALUES (${hash}, ${this.ai.embeddingModel}, ${`[${vector!.join(',')}]`}::vector)
      ON CONFLICT DO NOTHING`;
    return vector!;
  }

  /** Deletes what nobody searched for a while (the nightly job). */
  async forgetUnused(): Promise<number> {
    return this.prisma.$executeRaw`
      DELETE FROM search_query_embedding
       WHERE last_used_at < now() - make_interval(days => ${QUERY_CACHE_DAYS}::int)`;
  }
}

/** The cache key of a normalized text. */
export function queryHash(normalized: string): Buffer {
  return createHash('sha256').update(normalized).digest();
}

/** One key for "Machine  Learning " and "machine learning". */
export function normalize(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
}
