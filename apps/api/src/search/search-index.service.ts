import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { SearchDocumentsService } from './search-documents.service';
import { QueryEmbeddingService } from './query-embedding.service';
import type { SearchEngine } from './search-engine';
import {
  LOG_AGAIN_MS,
  OUTBOX_BATCH,
  OUTBOX_KEEP_DAYS,
  READY_FOR_MS,
  SEARCH_ENGINE,
  SEARCH_KINDS,
  SYNC_BATCH,
  SYNC_LATE_MS,
  type SearchKind,
} from './search.constants';

/**
 * Keeps Meilisearch equal to the public data in PostgreSQL (task-111). Every
 * method runs in the search queue, one job at a time: two at once could send
 * an old copy of a row after a new one.
 */
@Injectable()
export class SearchIndexService {
  private readonly logger = new Logger(SearchIndexService.name);
  private readonly ready = new Set<SearchKind>();
  private readyAt = 0;
  private loggedAt = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly documents: SearchDocumentsService,
    private readonly queries: QueryEmbeddingService,
    @Inject(SEARCH_ENGINE) private readonly engine: SearchEngine | null,
  ) {}

  /**
   * Sends what changed since the last run. An outbox row is deleted only after
   * Meilisearch applied it, so a failure anywhere leaves it for the next run,
   * and a repeat does no harm: it sends the row as it is now. Does not throw
   * when Meilisearch is away: it runs again in two seconds.
   */
  async sync(): Promise<number> {
    if (!this.engine) return 0;
    let sent = 0;
    try {
      // Now and then again: an index can disappear while nothing changes
      if (Date.now() - this.readyAt > READY_FOR_MS) {
        this.ready.clear();
        this.readyAt = Date.now();
      }
      for (const kind of SEARCH_KINDS) await this.ensure(kind);
      for (;;) {
        const rows = await this.prisma.searchOutbox.findMany({
          orderBy: { id: 'asc' },
          take: OUTBOX_BATCH,
        });
        for (const kind of SEARCH_KINDS) {
          const changed = [
            ...new Set(
              rows.filter((r) => r.kind === kind).map((r) => r.entityId),
            ),
          ];
          for (let n = 0; n < changed.length; n += SYNC_BATCH) {
            const ids = new Set(changed.slice(n, n + SYNC_BATCH));
            const documents = await this.documents.byIds(kind, [...ids]);
            for (const { id } of documents) ids.delete(id);
            await this.engine.apply(kind, documents, [...ids]);
          }
        }
        // Exactly the rows read: one with a lower id can still be on its way
        // in a transaction that has not committed
        await this.prisma.$executeRaw`
          DELETE FROM search_outbox WHERE id = ANY(${rows.map((r) => r.id)}::bigint[])`;
        sent += rows.length;
        if (rows.length < OUTBOX_BATCH) break;
      }
      if (sent > 0) this.logger.log(`sent ${sent} changes to Meilisearch`);
    } catch (error) {
      this.ready.clear(); // the server may come back empty
      await this.reportFailure(error);
    }
    return sent;
  }

  /** Builds an index that does not exist yet: a first start, or a new version. */
  private async ensure(kind: SearchKind): Promise<void> {
    if (this.ready.has(kind)) return;
    if (!(await this.engine!.exists(kind))) await this.rebuild(kind);
    this.ready.add(kind);
  }

  /** Refills an index from PostgreSQL while the old one keeps answering. */
  async rebuild(kind: SearchKind): Promise<number> {
    if (!this.engine) {
      throw new Error('MEILI_URL is not set: there is no index to rebuild');
    }
    const started = Date.now();
    const count = await this.engine.replace(
      kind,
      this.documents.all(kind, SYNC_BATCH),
    );
    this.logger.log(
      `rebuilt the ${kind} index: ${count} documents in ${Date.now() - started} ms`,
    );
    return count;
  }

  /**
   * Compares both sides and puts every difference in the outbox. Returns how
   * many it found: more than zero after a quiet night means a write that no
   * trigger covers (a topic's rename, for example).
   */
  async repair(kind: SearchKind): Promise<number> {
    if (!this.engine) return 0;
    let found = 0;
    const requeue = async (ids: string[]) => {
      if (ids.length === 0) return;
      found += ids.length;
      await this.prisma.searchOutbox.createMany({
        data: ids.map((entityId) => ({ kind, entityId })),
      });
    };
    for await (const ids of this.documents.ids(kind, SYNC_BATCH)) {
      const rows = await this.documents.byIds(kind, ids, false);
      const indexed = await this.engine.hashes(kind, ids);
      await requeue(
        rows.filter((r) => indexed.get(r.id) !== r.hash).map((r) => r.id),
      );
    }
    for await (const ids of this.engine.ids(kind)) {
      const rows = await this.documents.byIds(kind, ids, false);
      const publicIds = new Set(rows.map((row) => row.id));
      await requeue(ids.filter((id) => !publicIds.has(id)));
    }
    if (found > 0) {
      this.logger.warn(`repairing ${found} differences in the ${kind} index`);
    }
    return found;
  }

  /** The nightly job. Without Meilisearch it only empties the old outbox. */
  async nightly(): Promise<void> {
    await this.queries.forgetUnused();
    if (!this.engine) {
      await this.prisma.$executeRaw`
        DELETE FROM search_outbox
         WHERE created_at < now() - make_interval(days => ${OUTBOX_KEEP_DAYS}::int)`;
      return;
    }
    await this.sync();
    for (const kind of SEARCH_KINDS) await this.repair(kind);
    await this.sync();
    const old = await this.engine.removeOldVersions();
    if (old.length > 0) this.logger.log(`deleted ${old.join(', ')}`);
  }

  /** A warning, and an error an alert can watch for once changes wait long. */
  private async reportFailure(error: unknown): Promise<void> {
    if (Date.now() - this.loggedAt < LOG_AGAIN_MS) return;
    this.loggedAt = Date.now();
    const oldest = await this.prisma.searchOutbox.findFirst({
      orderBy: { id: 'asc' },
      select: { createdAt: true },
    });
    const waited = oldest ? Date.now() - oldest.createdAt.getTime() : 0;
    if (waited > SYNC_LATE_MS) {
      this.logger.error(
        `search index is behind by ${Math.round(waited / 60_000)} minutes: ${String(error)}`,
      );
    } else {
      this.logger.warn(`could not update the search index: ${String(error)}`);
    }
  }
}
