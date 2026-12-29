import { Logger } from '@nestjs/common';
import {
  BREAKER_FAILURES,
  BREAKER_OPEN_MS,
  LOG_AGAIN_MS,
  KEYWORD_RESULTS,
  MEANING_RESULTS,
  MIN_MEANING_SCORE,
  SEARCH_TIMEOUT_MS,
  type SearchKind,
} from './search.constants';
import { fuse } from './fuse';
import { EMBEDDER, INDEX_SETTINGS, INDEX_VERSION } from './index-settings';
import { MeiliError, type MeiliClient } from './meili.client';
import { findsEverything } from './search-text';

interface Results {
  hits: { id: string }[];
  estimatedTotalHits: number;
}

function keywordQuery({ q, filter, sort }: SearchRequest) {
  return {
    q,
    attributesToRetrieve: ['id'],
    matchingStrategy: 'all',
    ...(filter?.length && { filter }),
    ...(sort && { sort }),
  };
}

/** A swap only changes names: it waits for tasks before it, not for data. */
const SWAP_TIMEOUT_MS = 60_000;

export interface SearchDocument {
  id: string;
  hash: string; // of everything else in it, for the nightly comparison
  [field: string]: unknown;
}

export interface SearchRequest {
  kind: SearchKind;
  q: string;
  offset?: number;
  limit: number;
  /** Meilisearch filter expressions that must all hold; use `equals`. */
  filter?: string[];
  sort?: string[];
  /** Also search by meaning, with the search text as a vector (papers only). */
  vector?: number[] | null;
}

export interface SearchHits {
  ids: string[]; // best first
  total: number; // an estimate, at most MAX_RESULTS
}

/** The rows in the order of `ids`; an id whose row is gone is left out. */
export function inOrder<T extends { id: string }>(
  ids: string[],
  rows: T[],
): T[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

/** `field = "value"`, with the value quoted so it cannot add a condition. */
export function equals(field: string, value: string | boolean): string {
  if (typeof value === 'boolean') return `${field} = ${value}`;
  return `${field} = "${value.replace(/[\\"]/g, '\\$&')}"`;
}

/**
 * The public search indexes in Meilisearch. They hold a copy of public data
 * only, and a search returns ids: the caller loads the rows from PostgreSQL
 * and checks again that each is public.
 */
export class SearchEngine {
  private readonly logger = new Logger(SearchEngine.name);
  private failures = 0;
  /** Goes up with each failure that counts. */
  private round = 0;
  private skipUntil = 0;
  private loggedAt = 0;

  constructor(
    private readonly client: MeiliClient,
    /** Separates environments, and test runs, that share one server. */
    private readonly prefix = 'cedarscholar',
    private readonly timeoutMs = SEARCH_TIMEOUT_MS,
  ) {}

  indexName(kind: SearchKind): string {
    return `${this.prefix}_${kind.toLowerCase()}_v${INDEX_VERSION}`;
  }

  /** False while searches skip Meilisearch: no use preparing one. */
  get available(): boolean {
    return Date.now() >= this.skipUntil;
  }

  /**
   * Null when Meilisearch cannot answer: the caller searches PostgreSQL. Never
   * throws, and stops asking for a while after several failures, so a server
   * that hangs does not slow every search down. Null too for a text that would
   * return everything.
   */
  async search(request: SearchRequest): Promise<SearchHits | null> {
    if (!this.available || findsEverything(request.q)) return null;
    const { round } = this;
    try {
      const hits = request.vector
        ? await this.byBoth(request, request.vector)
        : await this.byKeyword(request);
      this.failures = 0;
      return hits;
    } catch (error) {
      this.failed(request.kind, error, round);
      return null;
    }
  }

  private async byKeyword(request: SearchRequest): Promise<SearchHits> {
    const { hits, estimatedTotalHits } = await this.client.request<Results>(
      'POST',
      `/indexes/${this.indexName(request.kind)}/search`,
      {
        ...keywordQuery(request),
        offset: request.offset ?? 0,
        limit: request.limit,
      },
      this.timeoutMs,
    );
    return { ids: hits.map((hit) => hit.id), total: estimatedTotalHits };
  }

  /**
   * By keyword and by meaning in one request, put together here. Always whole
   * lists, so every page is cut from the same one.
   */
  private async byBoth(
    request: SearchRequest,
    vector: number[],
  ): Promise<SearchHits> {
    const indexUid = this.indexName(request.kind);
    const { results } = await this.client.request<{ results: Results[] }>(
      'POST',
      '/multi-search',
      {
        queries: [
          { indexUid, ...keywordQuery(request), limit: KEYWORD_RESULTS },
          {
            indexUid,
            vector,
            hybrid: { embedder: EMBEDDER, semanticRatio: 1 },
            rankingScoreThreshold: MIN_MEANING_SCORE,
            attributesToRetrieve: ['id'],
            limit: MEANING_RESULTS,
            ...(request.filter?.length && { filter: request.filter }),
          },
        ],
      },
      this.timeoutMs,
    );
    const [keyword, meaning] = results.map(({ hits }) => hits.map((h) => h.id));
    const ids = fuse(keyword!, meaning!);
    const offset = request.offset ?? 0;
    return {
      ids: ids.slice(offset, offset + request.limit),
      total: ids.length,
    };
  }

  private failed(kind: SearchKind, error: unknown, round: number) {
    const missing =
      error instanceof MeiliError && error.code === 'index_not_found';
    // A missing index answers at once: only slow or broken ones are skipped.
    // Searches that ran at the same time as one that already counted met the
    // same slow moment: one pause in typing sends four
    if (!missing && round === this.round) {
      this.round++;
      if (++this.failures >= BREAKER_FAILURES) {
        this.failures = 0;
        this.skipUntil = Date.now() + BREAKER_OPEN_MS;
      }
    }
    if (Date.now() - this.loggedAt < LOG_AGAIN_MS) return;
    this.loggedAt = Date.now();
    this.logger.warn(
      missing
        ? `The ${kind} index is not built yet: PostgreSQL answers`
        : `Meilisearch did not answer (${String(error)}): PostgreSQL answers`,
    );
  }

  // ---------------------------------------------------------- indexing

  async exists(kind: SearchKind): Promise<boolean> {
    return (await this.createdAt(this.indexName(kind))) !== null;
  }

  private async createdAt(uid: string): Promise<string | null> {
    try {
      const index = await this.client.request<{ createdAt: string }>(
        'GET',
        `/indexes/${uid}`,
      );
      return index.createdAt;
    } catch (error) {
      if (error instanceof MeiliError && error.status === 404) return null;
      throw error;
    }
  }

  /** Adds or replaces documents, and removes others, in the live index. */
  async apply(
    kind: SearchKind,
    documents: SearchDocument[],
    removedIds: string[],
  ): Promise<void> {
    const path = `/indexes/${this.indexName(kind)}/documents`;
    if (documents.length > 0) await this.client.write('POST', path, documents);
    if (removedIds.length > 0) {
      await this.client.write('POST', `${path}/delete-batch`, removedIds);
    }
  }

  /**
   * Fills a new index from `batches` and puts it in place of the live one in
   * one step, so searches never see a half-filled index. One rebuild at a time
   * (the search queue runs one job at a time).
   */
  async replace(
    kind: SearchKind,
    batches: AsyncIterable<SearchDocument[]>,
  ): Promise<number> {
    const live = this.indexName(kind);
    const building = `${live}_building`;
    await this.remove(building); // left by a rebuild that did not finish
    await this.client.write('POST', '/indexes', {
      uid: building,
      primaryKey: 'id',
    });
    await this.client.write(
      'PATCH',
      `/indexes/${building}/settings`,
      INDEX_SETTINGS[kind],
    );
    let count = 0;
    let previous: number | undefined;
    for await (const documents of batches) {
      const task = await this.client.enqueue(
        'POST',
        `/indexes/${building}/documents`,
        documents,
      );
      // One batch waits while the next is read, and no more pile up
      if (previous !== undefined) await this.client.finished(previous);
      previous = task;
      count += documents.length;
    }
    if (previous !== undefined) await this.client.finished(previous);
    await this.swap(building, live);
    await this.remove(building);
    return count;
  }

  /**
   * Waits for the new index to answer under the live name, by its creation
   * date: a key limited to our indexes may not read the swap's own task, which
   * belongs to no index.
   */
  private async swap(building: string, live: string): Promise<void> {
    const built = await this.createdAt(building);
    // The first build has nothing to swap with, and takes the name
    const rename = (await this.createdAt(live)) === null;
    await this.client.enqueue('POST', '/swap-indexes', [
      { indexes: [building, live], ...(rename && { rename }) },
    ]);
    const deadline = Date.now() + SWAP_TIMEOUT_MS;
    while ((await this.createdAt(live)) !== built) {
      if (Date.now() > deadline) throw new Error(`${live} was not swapped`);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }

  /** The hash of each of these documents that the index holds. */
  async hashes(kind: SearchKind, ids: string[]): Promise<Map<string, string>> {
    const { results } = await this.client.request<{
      results: { id: string; hash: string }[];
    }>('POST', `/indexes/${this.indexName(kind)}/documents/fetch`, {
      ids,
      fields: ['id', 'hash'],
      limit: ids.length,
    });
    return new Map(results.map((row) => [row.id, row.hash]));
  }

  /** Every id in the index, a page at a time. */
  async *ids(kind: SearchKind, pageSize = 1_000): AsyncGenerator<string[]> {
    for (let offset = 0; ; offset += pageSize) {
      const { results } = await this.client.request<{
        results: { id: string }[];
      }>('POST', `/indexes/${this.indexName(kind)}/documents/fetch`, {
        fields: ['id'],
        limit: pageSize,
        offset,
      });
      if (results.length > 0) yield results.map((row) => row.id);
      if (results.length < pageSize) return;
    }
  }

  /** Deletes our indexes of older versions. */
  async removeOldVersions(): Promise<string[]> {
    const { results } = await this.client.request<{
      results: { uid: string }[];
    }>('GET', '/indexes?limit=1000');
    const ours = new RegExp(`^${this.prefix}_[a-z]+_v(\\d+)(_building)?$`);
    const old = results
      .map(({ uid }) => uid)
      .filter(
        (uid) => Number(ours.exec(uid)?.[1] ?? INDEX_VERSION) < INDEX_VERSION,
      );
    for (const uid of old) await this.remove(uid);
    return old;
  }

  private async remove(uid: string): Promise<void> {
    try {
      await this.client.write('DELETE', `/indexes/${uid}`);
    } catch (error) {
      if (!(error instanceof MeiliError && error.code === 'index_not_found')) {
        throw error;
      }
    }
  }
}

export { EMBEDDER };
