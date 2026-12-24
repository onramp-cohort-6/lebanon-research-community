import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CollectionCreateRequest,
  CollectionDeleteResponse,
  CollectionDetailResponse,
  CollectionListResponse,
  CollectionPaper,
  CollectionResponse,
  PaperSaveResponse,
} from '@repo/contracts';
import { Prisma } from '@repo/db';
import { PrismaService } from '../database/prisma.service';

const DEFAULT_NAME = 'Reading list';
const MAX_LISTS = 50;
const PREVIEW_SIZE = 3;
const LIST_NOT_FOUND = 'Reading list not found.';

const listInclude = {
  _count: { select: { papers: true } },
  papers: {
    orderBy: [{ position: 'asc' }, { addedAt: 'asc' }],
    take: PREVIEW_SIZE,
    select: { paper: { select: { id: true, title: true } } },
  },
} satisfies Prisma.CollectionInclude;

type ListRow = Prisma.CollectionGetPayload<{ include: typeof listInclude }>;

function toResponse(row: ListRow): CollectionResponse {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    isDefault: row.isDefault,
    paperCount: row._count.papers,
    preview: row.papers.map((p) => p.paper),
    updatedAt: row.updatedAt.toISOString(),
  };
}

type Tx = Prisma.TransactionClient;
type PaperWithoutCopies = Omit<CollectionPaper, 'workspaceCopies'>;

/**
 * A person's reading lists of public papers (task-33). Every query runs in
 * `forUser`, so row-level security hides other people's lists.
 */
@Injectable()
export class CollectionsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string): Promise<CollectionListResponse> {
    const rows = await this.prisma.forUser(userId, async (tx) => {
      await this.ensureDefault(tx, userId);
      return tx.collection.findMany({
        where: { userId },
        include: listInclude,
        orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }, { id: 'desc' }],
      });
    });
    return { collections: rows.map(toResponse) };
  }

  async create(
    userId: string,
    input: CollectionCreateRequest,
  ): Promise<CollectionResponse> {
    const row = await this.prisma.forUser(userId, async (tx) => {
      // One create at a time per person, so two cannot both pass the limit
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`collections:${userId}`}, 0))`;
      // The default list holds one of the places, whether or not it exists yet
      const others = await tx.collection.count({
        where: { userId, isDefault: false },
      });
      if (others >= MAX_LISTS - 1) {
        throw new BadRequestException(
          `You can keep up to ${MAX_LISTS} reading lists.`,
        );
      }
      return tx.collection.create({
        data: {
          userId,
          name: input.name,
          description: input.description || null,
        },
        include: listInclude,
      });
    });
    return toResponse(row);
  }

  async detail(userId: string, id: string): Promise<CollectionDetailResponse> {
    const found = await this.prisma.forUser(userId, (tx) =>
      this.read(tx, userId, id),
    );
    return this.withCopies(userId, found);
  }

  async remove(userId: string, id: string): Promise<CollectionDeleteResponse> {
    await this.prisma.forUser(userId, async (tx) => {
      const deleted = await tx.collection.deleteMany({
        where: { id, userId, isDefault: false },
      });
      if (deleted.count > 0) return;
      const isDefault = await tx.collection.findFirst({
        where: { id, userId },
        select: { id: true },
      });
      if (isDefault) {
        throw new BadRequestException(
          'Your default reading list cannot be deleted.',
        );
      }
      throw new NotFoundException(LIST_NOT_FOUND);
    });
    return { deleted: true };
  }

  async reorder(
    userId: string,
    id: string,
    paperIds: string[],
  ): Promise<CollectionDetailResponse> {
    const found = await this.prisma.forUser(userId, async (tx) => {
      // Locked, so a save or another reorder waits for this one
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM collection
        WHERE id = ${id}::uuid AND user_id = ${userId}::uuid
        FOR UPDATE`;
      if (locked.length === 0) throw new NotFoundException(LIST_NOT_FOUND);

      const rows = await tx.collectionPaper.findMany({
        where: { collectionId: id, userId },
        select: { paperId: true },
      });
      const held = new Set(rows.map((r) => r.paperId));
      const given = new Set(paperIds);
      if (
        given.size !== paperIds.length ||
        given.size !== held.size ||
        !paperIds.every((paperId) => held.has(paperId))
      ) {
        throw new BadRequestException(
          'The order must list every paper in this reading list once.',
        );
      }

      await tx.$executeRaw`
        UPDATE collection_paper cp SET position = o.ord - 1
        FROM unnest(${paperIds}::uuid[]) WITH ORDINALITY AS o(paper_id, ord)
        WHERE cp.collection_id = ${id}::uuid AND cp.paper_id = o.paper_id`;
      await tx.collection.updateMany({
        where: { id, userId },
        data: { updatedAt: new Date() },
      });
      return this.read(tx, userId, id);
    });
    return this.withCopies(userId, found);
  }

  async removePaper(
    userId: string,
    id: string,
    paperId: string,
  ): Promise<void> {
    await this.prisma.forUser(userId, async (tx) => {
      // The list first: it locks the row as save and reorder do, so a removal
      // waits for them instead of deadlocking. The 404 below rolls it back
      await tx.collection.updateMany({
        where: { id, userId },
        data: { updatedAt: new Date() },
      });
      // Another user's list matches nothing either: row-level security
      const removed = await tx.collectionPaper.deleteMany({
        where: { userId, collectionId: id, paperId },
      });
      if (removed.count === 0) {
        throw new NotFoundException('This paper is not in this reading list.');
      }
    });
  }

  /** Sets exactly which of the caller's lists hold the paper. */
  save(
    userId: string,
    paperId: string,
    collectionIds: string[],
  ): Promise<PaperSaveResponse> {
    const wanted = [...new Set(collectionIds)];
    return this.prisma.forUser(userId, async (tx) => {
      await this.ensureDefault(tx, userId);
      const paper = await tx.paper.findFirst({
        where: { id: paperId },
        select: { id: true },
      });
      if (!paper) throw new NotFoundException('Paper not found.');

      // All the caller's lists, locked in one order: two saves take turns, so
      // each reads the positions the other wrote
      const lists = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM collection WHERE user_id = ${userId}::uuid
        ORDER BY id FOR UPDATE`;
      const mine = new Set(lists.map((l) => l.id));
      if (!wanted.every((id) => mine.has(id))) {
        throw new NotFoundException(LIST_NOT_FOUND);
      }

      const holding = new Set(
        (
          await tx.collectionPaper.findMany({
            where: { userId, paperId },
            select: { collectionId: true },
          })
        ).map((r) => r.collectionId),
      );
      const added = wanted.filter((id) => !holding.has(id));
      const removed = [...holding].filter((id) => !wanted.includes(id));

      if (removed.length > 0) {
        await tx.collectionPaper.deleteMany({
          where: { userId, paperId, collectionId: { in: removed } },
        });
      }
      if (added.length > 0) {
        await tx.$executeRaw`
          INSERT INTO collection_paper (user_id, collection_id, paper_id, position)
          SELECT c.user_id, c.id, ${paperId}::uuid,
            (SELECT COALESCE(MAX(p.position), -1) + 1 FROM collection_paper p
             WHERE p.collection_id = c.id)
          FROM collection c
          WHERE c.user_id = ${userId}::uuid
            AND c.id IN (${Prisma.join(added.map((id) => Prisma.sql`${id}::uuid`))})`;
      }
      const changed = [...added, ...removed];
      if (changed.length > 0) {
        await tx.collection.updateMany({
          where: { userId, id: { in: changed } },
          data: { updatedAt: new Date() },
        });
      }
      return { collectionIds: wanted };
    });
  }

  /** The default list is made the first time it is needed. */
  private async ensureDefault(tx: Tx, userId: string): Promise<void> {
    // Prisma makes ids itself, so the column has no default: uuidv7() here
    await tx.$executeRaw`
      INSERT INTO collection (id, user_id, name, is_default, updated_at)
      VALUES (uuidv7(), ${userId}::uuid, ${DEFAULT_NAME}, true, now())
      ON CONFLICT (user_id) WHERE is_default DO NOTHING`;
  }

  private async read(tx: Tx, userId: string, id: string) {
    const list = await tx.collection.findFirst({
      where: { id, userId },
      include: listInclude,
    });
    if (!list) throw new NotFoundException(LIST_NOT_FOUND);
    const rows = await tx.collectionPaper.findMany({
      where: { collectionId: id, userId },
      orderBy: [{ position: 'asc' }, { addedAt: 'asc' }],
      select: {
        addedAt: true,
        paper: {
          select: {
            id: true,
            title: true,
            venue: true,
            year: true,
            arxivId: true,
            doi: true,
            authors: {
              orderBy: { position: 'asc' },
              select: { name: true },
            },
          },
        },
      },
    });
    const papers: PaperWithoutCopies[] = rows.map(({ addedAt, paper }) => ({
      ...paper,
      authors: paper.authors.map((a) => a.name),
      addedAt: addedAt.toISOString(),
    }));
    return { ...toResponse(list), papers };
  }

  /**
   * Adds the copies of each paper in the caller's own clubs. Each club's
   * library is read inside that club's scope, after the list's transaction.
   */
  private async withCopies(
    userId: string,
    list: CollectionResponse & { papers: PaperWithoutCopies[] },
  ): Promise<CollectionDetailResponse> {
    const copies = new Map<string, CollectionPaper['workspaceCopies']>();
    const paperIds = list.papers.map((p) => p.id);
    if (paperIds.length > 0) {
      const memberships = await this.prisma.forUser(userId, (tx) =>
        tx.membership.findMany({
          where: { userId },
          orderBy: { joinedAt: 'asc' },
          select: { workspaceId: true },
        }),
      );
      // One at a time: each takes a pooled connection
      for (const { workspaceId } of memberships) {
        const rows = await this.prisma.forWorkspace(workspaceId, userId, (tx) =>
          tx.workspacePaper.findMany({
            where: { paperId: { in: paperIds } },
            select: {
              id: true,
              paperId: true,
              workspace: { select: { slug: true, name: true } },
            },
          }),
        );
        for (const row of rows) {
          if (!row.paperId) continue;
          const found = copies.get(row.paperId) ?? [];
          found.push({
            workspaceSlug: row.workspace.slug,
            workspaceName: row.workspace.name,
            workspacePaperId: row.id,
          });
          copies.set(row.paperId, found);
        }
      }
    }
    return {
      ...list,
      papers: list.papers.map((p) => ({
        ...p,
        workspaceCopies: copies.get(p.id) ?? [],
      })),
    };
  }
}
