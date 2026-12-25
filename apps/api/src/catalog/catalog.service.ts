import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  PaperCardResponse,
  PaperDetailResponse,
  PaperFeedRequest,
  PaperFeedResponse,
} from '@repo/contracts';
import { Prisma } from '@repo/db';
import { PrismaService } from '../database/prisma.service';
import { workspaceCopies } from '../papers/workspace-copies';
import {
  decodeCatalogCursor,
  encodeCatalogCursor,
  type CatalogOrder,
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
  authors: { select: { name: true }, orderBy: { position: 'asc' } },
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

/**
 * The public paper catalog (task-50): public metadata, for any signed-in
 * user. `paper` belongs to no workspace, and a club's private draft has no
 * row in it, so a draft cannot appear here. Everything a club adds to a paper
 * stays out; the caller's own reading lists and clubs are added to each card.
 */
@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    userId: string,
    query: PaperFeedRequest,
  ): Promise<PaperFeedResponse> {
    const order = orderOf(query);
    const cursor = decodeCatalogCursor(query.cursor, order);
    if (query.topic) await this.assertTopic(query.topic);

    const filters = [
      // Until its lookup finds it, a paper is only an identifier someone
      // typed: nothing says yet that it exists or is public
      Prisma.sql`p.lookup_status = 'FOUND'`,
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
    if (cursor) {
      filters.push(
        Prisma.sql`(${key}, p.id) < (${cursor.key}::float8, ${cursor.id}::uuid)`,
      );
    }
    const found = await this.prisma.$queryRaw<{ id: string; key: number }[]>`
      SELECT p.id::text AS id, ${key} AS key
        FROM paper p
       CROSS JOIN websearch_to_tsquery('english', ${query.q ?? ''}) AS s(query)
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
    return { ...card, ...paper, overview: [], similar };
  }

  /** The papers that share the most subtopics with this one. */
  private async similar(id: string): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT p.id::text AS id
        FROM paper_subtopic mine
        JOIN paper_subtopic theirs
          ON theirs.subtopic_id = mine.subtopic_id AND theirs.paper_id <> mine.paper_id
        JOIN paper p ON p.id = theirs.paper_id AND p.lookup_status = 'FOUND'
       WHERE mine.paper_id = ${id}::uuid
       GROUP BY p.id
       ORDER BY count(*) DESC, p.id DESC
       LIMIT ${SIMILAR_PAPERS}`;
    return rows.map((row) => row.id);
  }

  /** The cards of these papers, in the order given. */
  private async cards(
    userId: string,
    ids: string[],
  ): Promise<PaperCardResponse[]> {
    if (ids.length === 0) return [];
    const papers = await this.prisma.paper.findMany({
      where: { id: { in: ids } },
      select: cardSelect,
    });
    const saved = await this.prisma.forUser(userId, (tx) =>
      tx.collectionPaper.findMany({
        where: { userId, paperId: { in: ids } },
        select: { paperId: true, collectionId: true },
      }),
    );
    const copies = await workspaceCopies(this.prisma, userId, ids);
    const byId = new Map(papers.map((paper) => [paper.id, paper]));
    return ids.flatMap((id) => {
      const paper = byId.get(id);
      if (!paper) return [];
      const { authors, subtopics, ...metadata } = paper;
      return [
        {
          ...metadata,
          // Names only: Crossref and arXiv do not say whose account it is, or
          // where the authors work
          authors: authors.map(({ name }) => ({ id: null, name })),
          institutions: [],
          topic: subtopics[0]?.subtopic.topic.slug ?? null,
          subtopics: subtopics.map(({ subtopic }) => subtopic.name),
          postCount: 0, // there are no posts (task-36 removes the field)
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

function orderOf({ sort, q }: PaperFeedRequest): CatalogOrder {
  if (sort === 'cited') return 'cited';
  if (sort) return 'new'; // 'discussed' too: there are no posts to count
  return q ? 'match' : 'new';
}
