import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type {
  PaperCardResponse,
  PaperDetailResponse,
  PaperFeedQuery,
  PaperFeedResponse,
  PaperType,
} from '@repo/contracts';
import { Prisma } from '@repo/db';
import { PrismaService } from '../database/prisma.service';
import { workspaceCopies } from '../papers/workspace-copies';
import { equals, type SearchEngine } from '../search/search-engine';
import {
  MAX_RESULTS,
  MORE_UNAVAILABLE,
  SEARCH_ENGINE,
} from '../search/search.constants';
import { QueryEmbeddingService } from '../search/query-embedding.service';
import {
  asksForExactWords,
  engineCanAnswer,
  withoutLooseDashes,
} from '../search/search-text';
import {
  decodeCatalogCursor,
  encodeCatalogCursor,
  type CatalogOrder,
  type OffsetCursor,
} from './catalog-cursor';

const PAGE_SIZE = 20;
const SIMILAR_PAPERS = 3;

const cardSelect = {
  id: true,
  title: true,
  takeaway: true,
  venue: true,
  year: true,
  arxivId: true,
  citationCount: true,
  type: true,
  authorships: { select: { position: true, userId: true } },
  authors: {
    select: { position: true, name: true },
    orderBy: { position: 'asc' },
  },
  subtopics: {
    select: {
      subtopic: { select: { name: true, topic: { select: { slug: true } } } },
    },
    orderBy: [
      { subtopic: { topic: { position: 'asc' } } },
      { subtopic: { position: 'asc' } },
    ],
  },
} satisfies Prisma.PaperSelect;

/** What each order sorts by, highest first; an unknown value comes last. */
const SORT_KEY: Record<CatalogOrder, Prisma.Sql> = {
  match: Prisma.sql`ts_rank(p.search_text, s.query)::float8`,
  new: Prisma.sql`coalesce(p.year, -1)::float8`,
  cited: Prisma.sql`coalesce(p.citation_count, -1)::float8`,
};

/** The same orders in Meilisearch; it puts an unknown value last by itself. */
const ENGINE_SORT: Record<CatalogOrder, string[] | undefined> = {
  match: undefined,
  new: ['year:desc', 'id:desc'],
  cited: ['citationCount:desc', 'id:desc'],
};

/**
 * The public paper catalog (task-50): public metadata, for any signed-in
 * user. `paper` belongs to no workspace, and a club's private draft has no
 * row in it, so a draft cannot appear here. Everything a club adds to a paper
 * stays out; the caller's own reading lists and clubs are added to each card.
 */
@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(SEARCH_ENGINE) private readonly engine: SearchEngine | null,
    private readonly queryEmbedding: QueryEmbeddingService,
  ) {}

  /** One page of the catalog. Without a user the cards hold no viewer data. */
  async list(
    userId: string | null,
    query: PaperFeedQuery,
  ): Promise<PaperFeedResponse> {
    const order = orderOf(query);
    const cursor = decodeCatalogCursor(query.cursor, order);
    if (query.topic) await this.assertTopic(query.topic);
    // A keyset cursor was made by PostgreSQL, which then finishes the list
    if (query.q && !(cursor && 'id' in cursor)) {
      const page = await this.searchEngine(
        userId,
        { ...query, q: query.q },
        order,
        cursor,
      );
      if (page) return page;
      // PostgreSQL has another order: its page two could repeat page one
      if (cursor) throw new ServiceUnavailableException(MORE_UNAVAILABLE);
    }

    const filters = [
      // Until its lookup finds it, a paper is only an identifier someone
      // typed: nothing says yet that it exists or is public
      Prisma.sql`p.lookup_status = 'FOUND'`,
      // A DOI of a dataset or a whole journal is not a paper to browse
      Prisma.sql`p.type IS DISTINCT FROM 'OTHER'`,
    ];
    if (query.topic) {
      filters.push(Prisma.sql`EXISTS (
        SELECT 1 FROM paper_subtopic ps
          JOIN subtopic st ON st.id = ps.subtopic_id
          JOIN topic t ON t.id = st.topic_id
         WHERE ps.paper_id = p.id AND t.slug = ${query.topic})`);
    }
    if (query.q) {
      // A search of only common or excluded words ("the", "-cedar") has
      // nothing to look for (querytree) and finds nothing, as in a library
      filters.push(Prisma.sql`p.search_text @@ s.query
        AND querytree(s.query) NOT IN ('', 'T')`);
    }
    const key = SORT_KEY[order];
    if (cursor && 'id' in cursor) {
      filters.push(
        Prisma.sql`(${key}, p.id) < (${cursor.key}::float8, ${cursor.id}::uuid)`,
      );
    }
    const found = await this.prisma.$queryRaw<{ id: string; key: number }[]>`
      SELECT p.id::text AS id, ${key} AS key
        FROM paper p
       CROSS JOIN websearch_to_tsquery('english', ${withoutLooseDashes(query.q ?? '')}) AS s(query)
       WHERE ${Prisma.join(filters, ' AND ')}
       ORDER BY key DESC, p.id DESC
       LIMIT ${PAGE_SIZE + 1}`;

    const page = found.slice(0, PAGE_SIZE);
    const last = page.at(-1);
    return {
      papers: await this.cards(
        userId,
        page.map((row) => row.id),
      ),
      nextCursor:
        found.length > PAGE_SIZE && last
          ? encodeCatalogCursor({ order, ...last })
          : null,
    };
  }

  /**
   * One page from Meilisearch (task-111), or null when PostgreSQL must answer.
   * It gives ids only: `cards` reads them from PostgreSQL and leaves out one
   * that is gone or no longer public since the index last heard of it.
   */
  private async searchEngine(
    userId: string | null,
    query: { q: string; topic?: string; meaning?: boolean },
    order: CatalogOrder,
    cursor: OffsetCursor | null,
  ): Promise<PaperFeedResponse | null> {
    if (!this.engine?.available || !engineCanAnswer(query.q)) return null;
    const offset = cursor?.offset ?? 0;
    // Only the best-match order: by date or citations, a paper that is only
    // close in meaning would come before one that has the words
    const byMeaning =
      query.meaning && order === 'match' && !asksForExactWords(query.q);
    // Every page comes from the kind of list the first one did
    const vector =
      userId && byMeaning && (cursor?.meaning ?? true)
        ? await this.queryEmbedding.vectorOf(userId, query.q)
        : null;
    if (cursor?.meaning && !vector) return null;
    const found = await this.engine.search({
      kind: 'PAPER',
      q: query.q,
      offset,
      limit: PAGE_SIZE + 1,
      filter: query.topic ? [equals('topics', query.topic)] : [],
      sort: ENGINE_SORT[order],
      vector,
    });
    if (!found) return null;
    const next = offset + PAGE_SIZE;
    return {
      papers: await this.cards(userId, found.ids.slice(0, PAGE_SIZE), {
        topic: query.topic,
      }),
      nextCursor:
        found.ids.length > PAGE_SIZE && next < MAX_RESULTS
          ? encodeCatalogCursor({ order, offset: next, meaning: !!vector })
          : null,
    };
  }

  /** Any catalog row opens by its id: a reading list can hold one not found. */
  async detail(userId: string, id: string): Promise<PaperDetailResponse> {
    const paper = await this.prisma.paper.findUnique({
      where: { id },
      select: { abstract: true, doi: true },
    });
    if (!paper) throw new NotFoundException('Paper not found.');
    const similarIds = await this.similar(id);
    const [card, ...similar] = await this.cards(userId, [id, ...similarIds]);
    // The paper went between the two reads
    if (card?.id !== id) throw new NotFoundException('Paper not found.');
    return { ...card, ...paper, similar };
  }

  /** The papers that share the most subtopics with this one. */
  private async similar(id: string): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT p.id::text AS id
        FROM paper_subtopic mine
        JOIN paper_subtopic theirs
          ON theirs.subtopic_id = mine.subtopic_id AND theirs.paper_id <> mine.paper_id
        JOIN paper p ON p.id = theirs.paper_id AND p.lookup_status = 'FOUND'
         AND p.type IS DISTINCT FROM 'OTHER'
       WHERE mine.paper_id = ${id}::uuid
       GROUP BY p.id
       ORDER BY count(*) DESC, p.id DESC
       LIMIT ${SIMILAR_PAPERS}`;
    return rows.map((row) => row.id);
  }

  /**
   * The cards of these papers, in the order given. With `searched`, ids from
   * Meilisearch, one that is no longer public or in the topic is left out.
   */
  async cards(
    userId: string | null,
    ids: string[],
    searched?: { topic?: string },
  ): Promise<PaperCardResponse[]> {
    if (ids.length === 0) return [];
    const papers = await this.prisma.paper.findMany({
      where: {
        id: { in: ids },
        ...(searched && {
          lookupStatus: 'FOUND',
          OR: [{ type: null }, { type: { not: 'OTHER' } }],
        }),
        ...(searched?.topic && {
          subtopics: {
            some: { subtopic: { topic: { slug: searched.topic } } },
          },
        }),
      },
      select: cardSelect,
    });
    const saved = userId
      ? await this.prisma.forUser(userId, (tx) =>
          tx.collectionPaper.findMany({
            where: { userId, paperId: { in: ids } },
            select: { paperId: true, collectionId: true },
          }),
        )
      : [];
    const copies = userId
      ? await workspaceCopies(this.prisma, userId, ids)
      : new Map<string, PaperCardResponse['workspaceCopies']>();
    const byId = new Map(papers.map((paper) => [paper.id, paper]));
    return ids.flatMap((id) => {
      const paper = byId.get(id);
      if (!paper) return [];
      const { authors, authorships, subtopics, type, ...metadata } = paper;
      return [
        {
          ...metadata,
          type: type as PaperType | null, // paper_type_check
          // The account of an author who added the paper (task-115)
          authors: authors.map(({ position, name }) => ({
            id:
              authorships.find((a) => a.position === position)?.userId ?? null,
            name,
          })),
          topic: subtopics[0]?.subtopic.topic.slug ?? null,
          subtopics: subtopics.map(({ subtopic }) => subtopic.name),
          viewerCollectionIds: saved
            .filter((row) => row.paperId === id)
            .map((row) => row.collectionId),
          workspaceCopies: copies.get(id) ?? [],
        },
      ];
    });
  }

  private async assertTopic(slug: string): Promise<void> {
    const topic = await this.prisma.topic.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!topic) throw new BadRequestException(`Unknown topic: ${slug}.`);
  }
}

function orderOf({ sort, q }: PaperFeedQuery): CatalogOrder {
  return sort ?? (q ? 'match' : 'new');
}
