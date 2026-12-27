import { NotFoundException } from '@nestjs/common';
import type {
  PostCategory,
  PostReactionResponse,
  PostReactionType,
  PostResponse,
  PostVisibility,
} from '@repo/contracts';
import type { Prisma } from '@repo/db';

// How a post is read (task-41): who may see it, and its response with the
// counts of its comments and reactions. Shared by the services of this folder.

export type Tx = Prisma.TransactionClient;

export const postSelect = {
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

export const NOT_FOUND = 'Post not found.';

export async function myWorkspaceIds(
  tx: Tx,
  userId: string,
): Promise<string[]> {
  const rows = await tx.membership.findMany({
    where: { userId },
    select: { workspaceId: true },
  });
  return rows.map((row) => row.workspaceId);
}

/** The tenant filter of every read: public posts, and those of these clubs. */
export function visibleTo(workspaceIds: string[]): Prisma.PostWhereInput {
  return {
    OR: [{ visibility: 'PUBLIC' }, { workspaceId: { in: workspaceIds } }],
  };
}

export async function findVisible(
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
export async function administeredBy(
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

export async function toResponses(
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
  const engagement = await engagementOf(
    tx,
    userId,
    rows.map((row) => row.id),
  );
  return rows.map((row) => ({
    ...toResponse(
      row,
      row.authorOrganization
        ? administered.has(row.authorOrganization.id)
        : row.authorUser?.id === userId,
    ),
    ...engagement(row.id),
  }));
}

type Engagement = Pick<
  PostResponse,
  'reactions' | 'viewerReaction' | 'commentCount' | 'viewerHasSaved'
>;

const NO_ENGAGEMENT: Engagement = {
  reactions: { like: 0, congratulate: 0 },
  viewerReaction: null,
  commentCount: 0,
  viewerHasSaved: false,
};

/** Reactions, comments and the reader's own marks, read once for all these posts. */
async function engagementOf(
  tx: Tx,
  userId: string,
  postIds: string[],
): Promise<(postId: string) => Engagement> {
  if (postIds.length === 0) return () => NO_ENGAGEMENT;
  const postId = { in: postIds };
  const reactions = await reactionsOf(tx, userId, postIds);
  const comments = await tx.postComment.groupBy({
    by: ['postId'],
    where: { postId, deletedAt: null },
    _count: true,
  });
  const saved = await tx.savedPost.findMany({
    where: { userId, postId },
    select: { postId: true },
  });
  const commentCounts = new Map(comments.map((c) => [c.postId, c._count]));
  const savedIds = new Set(saved.map((s) => s.postId));
  return (id) => ({
    ...reactions(id),
    commentCount: commentCounts.get(id) ?? 0,
    viewerHasSaved: savedIds.has(id),
  });
}

export async function reactionsOf(
  tx: Tx,
  userId: string,
  postIds: string[],
): Promise<(postId: string) => PostReactionResponse> {
  const postId = { in: postIds };
  const counts = await tx.postReaction.groupBy({
    by: ['postId', 'type'],
    where: { postId },
    _count: true,
  });
  const mine = await tx.postReaction.findMany({
    where: { userId, postId },
    select: { postId: true, type: true },
  });
  const countOf = (id: string, type: PostReactionType) =>
    counts.find((c) => c.postId === id && c.type === type)?._count ?? 0;
  const mineByPost = new Map(mine.map((r) => [r.postId, r.type]));
  return (id) => ({
    reactions: {
      like: countOf(id, 'LIKE'),
      congratulate: countOf(id, 'CONGRATULATE'),
    },
    // post_reaction_type_check
    viewerReaction: (mineByPost.get(id) as PostReactionType) ?? null,
  });
}

/** A post nobody has reacted to yet, such as one just written. */
export function toResponse(
  row: PostRow,
  viewerCanDelete: boolean,
): PostResponse {
  return {
    id: row.id,
    author: toAuthor(row),
    category: row.category as PostCategory,
    visibility: row.visibility as PostVisibility,
    workspace: row.workspace,
    body: row.body,
    createdAt: row.createdAt.toISOString(),
    viewerCanDelete,
    ...NO_ENGAGEMENT,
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
