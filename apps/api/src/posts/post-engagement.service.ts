import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type {
  PostCommentCreateRequest,
  PostCommentListResponse,
  PostCommentResponse,
  PostCommentThread,
  PostFeedResponse,
  PostReactionResponse,
  PostReactionType,
} from '@repo/contracts';
import type { Prisma } from '@repo/db';
import { decodeCursor, encodeCursor } from '../connections/connections.service';
import { PrismaService } from '../database/prisma.service';
import { ResearchersService } from '../researchers/researchers.service';
import {
  myClubs,
  NOT_FOUND,
  postSelect,
  reactionsOf,
  toResponses,
  visibleTo,
  type Tx,
} from './post-reads';

export const COMMENTS_PAGE_SIZE = 20;
export const SAVED_PAGE_SIZE = 20;

const commentInclude = {
  user: {
    select: {
      id: true,
      name: true,
      profile: { select: { headline: true } },
    },
  },
} satisfies Prisma.PostCommentInclude;
const threadInclude = {
  ...commentInclude,
  replies: {
    where: { deletedAt: null },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: commentInclude,
  },
} satisfies Prisma.PostCommentInclude;

type CommentRow = Prisma.PostCommentGetPayload<{
  include: typeof commentInclude;
}>;

const NO_COMMENT = 'Comment not found.';

/**
 * Comments, reactions (task-59) and saved posts (task-108). Whoever can read
 * the post can use them; to anyone else the post does not exist (404), and
 * row-level security applies the same rule again.
 */
@Injectable()
export class PostEngagementService {
  private readonly logger = new Logger(PostEngagementService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly researchers: ResearchersService,
  ) {}

  comments(
    userId: string,
    postId: string,
    cursorValue?: string,
  ): Promise<PostCommentListResponse> {
    const cursor = decodeCursor(cursorValue);
    return this.onPost(userId, postId, async (tx) => {
      const rows = await tx.postComment.findMany({
        where: {
          postId,
          parentId: null,
          AND: [
            // A deleted comment stays only while it has replies
            {
              OR: [
                { deletedAt: null },
                { replies: { some: { deletedAt: null } } },
              ],
            },
            cursor
              ? {
                  OR: [
                    { createdAt: { lt: cursor.at } },
                    { createdAt: cursor.at, id: { lt: cursor.id } },
                  ],
                }
              : {},
          ],
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: COMMENTS_PAGE_SIZE + 1,
        include: threadInclude,
      });
      const total = await tx.postComment.count({
        where: { postId, deletedAt: null },
      });
      const page = rows.slice(0, COMMENTS_PAGE_SIZE);
      const last = page.at(-1);
      return {
        comments: page.map((row): PostCommentThread => ({
          ...toComment(row, userId),
          replies: row.replies.map((reply) => toComment(reply, userId)),
        })),
        total,
        nextCursor:
          rows.length > COMMENTS_PAGE_SIZE && last
            ? encodeCursor({ at: last.createdAt, id: last.id })
            : null,
      };
    });
  }

  async comment(
    userId: string,
    postId: string,
    { body, parentId }: PostCommentCreateRequest,
  ): Promise<PostCommentResponse> {
    // A comment links to its author's profile, which exists after onboarding
    if (!(await this.researchers.isVisible(userId))) {
      throw new ForbiddenException('Finish your profile before commenting.');
    }
    const row = await this.onPost(userId, postId, async (tx) => {
      if (parentId) await requireTopLevel(tx, postId, parentId);
      return tx.postComment.create({
        data: { postId, parentId, userId, body },
        include: commentInclude,
      });
    });
    this.logger.log(`comment ${row.id} on post ${postId} by ${userId}`);
    return toComment(row, userId);
  }

  /** The author only. The words are blanked and the row stays for its replies. */
  async removeComment(
    userId: string,
    postId: string,
    commentId: string,
  ): Promise<void> {
    await this.onPost(userId, postId, async (tx) => {
      const { count } = await tx.postComment.updateMany({
        where: { id: commentId, postId, userId, deletedAt: null },
        data: { body: '', deletedAt: new Date() },
      });
      if (count > 0) return;
      const other = await tx.postComment.findFirst({
        where: { id: commentId, postId, deletedAt: null },
        select: { id: true },
      });
      if (!other) throw new NotFoundException(NO_COMMENT);
      throw new ForbiddenException('Only its author can delete a comment.');
    });
    this.logger.log(`comment ${commentId} deleted by ${userId}`);
  }

  react(
    userId: string,
    postId: string,
    type: PostReactionType,
  ): Promise<PostReactionResponse> {
    return this.onPost(userId, postId, async (tx) => {
      // One statement, so two requests at once leave one reaction
      await tx.$executeRaw`
        INSERT INTO post_reaction (post_id, user_id, type)
        VALUES (${postId}::uuid, ${userId}::uuid, ${type})
        ON CONFLICT (post_id, user_id) DO UPDATE SET type = EXCLUDED.type`;
      return (await reactionsOf(tx, userId, [postId]))(postId);
    });
  }

  unreact(userId: string, postId: string): Promise<PostReactionResponse> {
    return this.onPost(userId, postId, async (tx) => {
      await tx.postReaction.deleteMany({ where: { postId, userId } });
      return (await reactionsOf(tx, userId, [postId]))(postId);
    });
  }

  async save(userId: string, postId: string): Promise<void> {
    await this.onPost(userId, postId, (tx) =>
      // Saving again keeps the first time
      tx.savedPost.createMany({
        data: { userId, postId },
        skipDuplicates: true,
      }),
    );
  }

  /** Works on any post, also one the user can no longer read. */
  async unsave(userId: string, postId: string): Promise<void> {
    await this.prisma.forUser(userId, (tx) =>
      tx.savedPost.deleteMany({ where: { userId, postId } }),
    );
  }

  /** Newest saved first, without the posts of clubs the user has left. */
  saved(userId: string, cursorValue?: string): Promise<PostFeedResponse> {
    const cursor = decodeCursor(cursorValue);
    return this.prisma.forUser(userId, async (tx) => {
      const clubs = await myClubs(tx, userId);
      const rows = await tx.savedPost.findMany({
        where: {
          userId,
          post: visibleTo([...clubs.keys()]),
          ...(cursor && {
            OR: [
              { savedAt: { lt: cursor.at } },
              { savedAt: cursor.at, postId: { lt: cursor.id } },
            ],
          }),
        },
        orderBy: [{ savedAt: 'desc' }, { postId: 'desc' }],
        take: SAVED_PAGE_SIZE + 1,
        select: { savedAt: true, postId: true, post: { select: postSelect } },
      });
      const page = rows.slice(0, SAVED_PAGE_SIZE);
      const last = page.at(-1);
      return {
        posts: await toResponses(
          tx,
          userId,
          page.map((row) => row.post),
          clubs,
        ),
        nextCursor:
          rows.length > SAVED_PAGE_SIZE && last
            ? encodeCursor({ at: last.savedAt, id: last.postId })
            : null,
      };
    });
  }

  /** Runs `work` on a post the user can read, or answers 404. */
  private async onPost<T>(
    userId: string,
    postId: string,
    work: (tx: Tx) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.prisma.forUser(userId, async (tx) => {
        await requireShared(tx, userId, postId);
        return work(tx);
      });
    } catch (error) {
      if (error instanceof HttpException) throw error;
      // The post may have been deleted meanwhile: then this is a 404 as well
      await this.prisma.forUser(userId, (tx) =>
        requireShared(tx, userId, postId),
      );
      throw error;
    }
  }
}

/**
 * A public post, or one of a club the user is in now. Narrower than opening a
 * post: an author who left the club can still open and delete theirs, but its
 * discussion belongs to the club.
 */
async function requireShared(
  tx: Tx,
  userId: string,
  postId: string,
): Promise<void> {
  const clubs = await myClubs(tx, userId);
  const post = await tx.post.findFirst({
    where: { id: postId, ...visibleTo([...clubs.keys()]) },
    select: { id: true },
  });
  if (!post) throw new NotFoundException(NOT_FOUND);
}

async function requireTopLevel(
  tx: Tx,
  postId: string,
  parentId: string,
): Promise<void> {
  const parent = await tx.postComment.findFirst({
    where: { id: parentId, postId, deletedAt: null },
    select: { parentId: true },
  });
  if (!parent) throw new NotFoundException(NO_COMMENT);
  if (parent.parentId) {
    throw new BadRequestException('Reply to the comment, not to a reply.');
  }
}

function toComment(row: CommentRow, userId: string): PostCommentResponse {
  const isDeleted = row.deletedAt !== null;
  return {
    id: row.id,
    parentId: row.parentId,
    isDeleted,
    author: isDeleted
      ? null
      : {
          id: row.user.id,
          name: row.user.name,
          headline: row.user.profile?.headline ?? '',
        },
    body: row.body,
    createdAt: row.createdAt.toISOString(),
    viewerCanDelete: !isDeleted && row.userId === userId,
  };
}
