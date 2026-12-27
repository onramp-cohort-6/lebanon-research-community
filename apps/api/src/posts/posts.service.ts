import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type {
  PostCategory,
  PostCreateRequest,
  PostFeedRequest,
  PostFeedResponse,
  PostResponse,
  PostVisibility,
} from '@repo/contracts';
import type { Prisma } from '@repo/db';
import { decodeCursor, encodeCursor } from '../connections/connections.service';
import { PrismaService } from '../database/prisma.service';
import { ResearchersService } from '../researchers/researchers.service';
import { FEED_PAGE_SIZE, feedQuery } from './feed-query';

const postSelect = {
  id: true,
  authorUser: {
    select: {
      id: true,
      name: true,
      profile: { select: { headline: true } },
    },
  },
  authorOrganization: { select: { id: true, name: true, shortName: true } },
  category: true,
  visibility: true,
  workspace: { select: { id: true, slug: true, name: true } },
  body: true,
  createdAt: true,
} satisfies Prisma.PostSelect;

type PostRow = Prisma.PostGetPayload<{ select: typeof postSelect }>;

const NOT_FOUND = 'Post not found.';

/**
 * Posts and the feed (task-41, PROJECT_CONTEXT.md 4.7). A post is public or
 * for one club's members. Reads span the reader's clubs, so they run in
 * `forUser` and filter by the clubs the reader is in; row-level security
 * applies the same rule again. To anyone outside the club, its post does not
 * exist: 404, never 403.
 */
@Injectable()
export class PostsService {
  private readonly logger = new Logger(PostsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly researchers: ResearchersService,
  ) {}

  async feed(
    userId: string,
    query: PostFeedRequest,
  ): Promise<PostFeedResponse> {
    const cursor = decodeCursor(query.cursor);
    return this.prisma.forUser(userId, async (tx) => {
      const mine = await myWorkspaceIds(tx, userId);
      const sql = feedQuery(query, mine, cursor, new Date());
      if (!sql) return { posts: [], nextCursor: null };
      const found = await tx.$queryRaw<{ id: string; createdAt: Date }[]>(sql);

      const page = found.slice(0, FEED_PAGE_SIZE);
      const last = page.at(-1);
      const rows = await tx.post.findMany({
        where: {
          id: { in: page.map((row) => row.id) },
          ...visibleTo(mine),
        },
        select: postSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      });
      return {
        posts: await toResponses(tx, userId, rows),
        nextCursor:
          found.length > FEED_PAGE_SIZE && last
            ? encodeCursor({ at: last.createdAt, id: last.id })
            : null,
      };
    });
  }

  async open(userId: string, id: string): Promise<PostResponse> {
    return this.prisma.forUser(userId, (tx) => findVisible(tx, userId, id));
  }

  async create(
    userId: string,
    input: PostCreateRequest,
  ): Promise<PostResponse> {
    // A post links to its author's profile, which exists after onboarding
    if (!(await this.researchers.isVisible(userId))) {
      throw new ForbiddenException('Finish your profile before posting.');
    }
    const post = await this.write(userId, input);
    this.logger.log(
      `post ${post.id} by ${userId} (${post.visibility}, ${post.category}, organization ${post.author.kind === 'ORGANIZATION' ? post.author.id : 'none'})`,
    );
    return post;
  }

  /** The author deletes their post; an institution's, any of its admins. */
  async remove(userId: string, id: string): Promise<void> {
    await this.prisma.forUser(userId, async (tx) => {
      const post = await findVisible(tx, userId, id);
      if (!post.viewerCanDelete) {
        throw new ForbiddenException('Only its author can delete a post.');
      }
      const { count } = await tx.post.deleteMany({
        where: { id, workspaceId: post.workspace?.id ?? null },
      });
      if (count === 0) throw new NotFoundException(NOT_FOUND); // deleted meanwhile
      if (post.author.kind === 'ORGANIZATION') {
        await audit(tx, userId, 'ORGANIZATION_POST_DELETED', post);
      }
    });
    this.logger.log(`post ${id} deleted by ${userId}`);
  }

  private write(
    userId: string,
    input: PostCreateRequest,
  ): Promise<PostResponse> {
    const { category, visibility, body } = input;
    if (input.visibility === 'WORKSPACE') {
      return this.prisma.forWorkspace(input.workspaceId, userId, async (tx) => {
        const member = await tx.membership.findFirst({
          where: { userId },
          select: { userId: true },
        });
        if (!member) throw new NotFoundException('Club not found.');
        const row = await tx.post.create({
          data: { authorUserId: userId, category, visibility, body },
          select: postSelect,
        });
        return toResponse(row, true);
      });
    }

    const { organizationId } = input;
    return this.prisma.forUser(userId, async (tx) => {
      if (organizationId) {
        const [administered] = await administeredBy(tx, userId, [
          organizationId,
        ]);
        if (!administered) {
          throw new ForbiddenException(
            'Only admins of the whole institution can post as it.',
          );
        }
      }
      const author = organizationId
        ? { authorOrganizationId: organizationId }
        : { authorUserId: userId };
      const row = await tx.post.create({
        data: { ...author, category, visibility, body },
        select: postSelect,
      });
      const post = toResponse(row, true);
      if (organizationId) {
        await audit(tx, userId, 'ORGANIZATION_POST_CREATED', post);
      }
      return post;
    });
  }
}

// ------------------------------------------------------------------ helpers

type Tx = Prisma.TransactionClient;

async function myWorkspaceIds(tx: Tx, userId: string): Promise<string[]> {
  const rows = await tx.membership.findMany({
    where: { userId },
    select: { workspaceId: true },
  });
  return rows.map((row) => row.workspaceId);
}

/** The tenant filter of every read: public posts, and those of these clubs. */
function visibleTo(workspaceIds: string[]): Prisma.PostWhereInput {
  return {
    OR: [{ visibility: 'PUBLIC' }, { workspaceId: { in: workspaceIds } }],
  };
}

async function findVisible(
  tx: Tx,
  userId: string,
  id: string,
): Promise<PostResponse> {
  const row = await tx.post.findFirst({
    where: { id, ...visibleTo(await myWorkspaceIds(tx, userId)) },
    select: postSelect,
  });
  if (!row) throw new NotFoundException(NOT_FOUND);
  const [post] = await toResponses(tx, userId, [row]);
  return post!;
}

/** Which of these institutions the user administers as a whole, not a unit. */
async function administeredBy(
  tx: Tx,
  userId: string,
  organizationIds: string[],
): Promise<string[]> {
  if (organizationIds.length === 0) return [];
  const rows = await tx.organizationAdmin.findMany({
    where: {
      userId,
      unitId: null,
      organizationId: { in: organizationIds },
      organization: { status: 'ACTIVE' },
    },
    select: { organizationId: true },
  });
  return rows.map((row) => row.organizationId);
}

/** An institution's post shows no person, so who acted is kept here. */
async function audit(
  tx: Tx,
  actorId: string,
  action: 'ORGANIZATION_POST_CREATED' | 'ORGANIZATION_POST_DELETED',
  post: PostResponse,
): Promise<void> {
  await tx.auditLog.create({
    data: {
      actorId,
      action,
      detail: { postId: post.id, organizationId: post.author.id },
    },
  });
}

async function toResponses(
  tx: Tx,
  userId: string,
  rows: PostRow[],
): Promise<PostResponse[]> {
  const organizationIds = rows.flatMap((row) =>
    row.authorOrganization ? [row.authorOrganization.id] : [],
  );
  const administered = new Set(
    await administeredBy(tx, userId, organizationIds),
  );
  return rows.map((row) =>
    toResponse(
      row,
      row.authorOrganization
        ? administered.has(row.authorOrganization.id)
        : row.authorUser?.id === userId,
    ),
  );
}

function toResponse(row: PostRow, viewerCanDelete: boolean): PostResponse {
  return {
    id: row.id,
    author: toAuthor(row),
    category: row.category as PostCategory,
    visibility: row.visibility as PostVisibility,
    workspace: row.workspace,
    body: row.body,
    createdAt: row.createdAt.toISOString(),
    viewerCanDelete,
  };
}

function toAuthor(row: PostRow): PostResponse['author'] {
  if (row.authorOrganization) {
    return { kind: 'ORGANIZATION', ...row.authorOrganization };
  }
  // post_one_author_check: with no organization there is a person
  const { id, name, profile } = row.authorUser!;
  return { kind: 'USER', id, name, headline: profile?.headline ?? '' };
}
