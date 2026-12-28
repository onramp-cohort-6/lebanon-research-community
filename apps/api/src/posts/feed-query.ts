import { Prisma } from '@repo/db';
import type { PostFeedRequest } from '@repo/contracts';

export const FEED_PAGE_SIZE = 20;

const DAY_MS = 24 * 60 * 60 * 1000;
const SINCE_DAYS = { day: 1, week: 7, month: 30 } as const;

/** Where a page ends: its last post's time and id. */
export interface FeedCursor {
  at: Date;
  id: string;
}

type Filters = Omit<PostFeedRequest, 'cursor'>;

/**
 * The ids of one page of the feed, newest first, plus one more when there is a
 * next page. Public posts and those of the reader's clubs are read separately,
 * so each half uses its own partial index, then merged (DATABASE_DESIGN.md
 * section 10). `myWorkspaceIds` is the tenant filter: a club filter only
 * narrows it, so naming a club the reader is not in finds nothing.
 * Null when the filters leave nothing to read.
 */
export function feedQuery(
  filters: Filters,
  myWorkspaceIds: string[],
  cursor: FeedCursor | null,
  now: Date,
): Prisma.Sql | null {
  const shared = sharedConditions(filters, cursor, now);
  const clubs = filters.workspaceId
    ? myWorkspaceIds.filter((id) => id === filters.workspaceId!.toLowerCase())
    : myWorkspaceIds;

  const halves: Prisma.Sql[] = [];
  if (filters.visibility !== 'WORKSPACE' && !filters.workspaceId) {
    halves.push(newest(Prisma.sql`p.visibility = 'PUBLIC'`, shared));
  }
  if (filters.visibility !== 'PUBLIC' && clubs.length > 0) {
    // Club by club: one scan of several clubs is not in time order, so it
    // would read every post they have to find the newest few
    const ofClub = newest(
      Prisma.sql`p.visibility = 'WORKSPACE' AND p.workspace_id = club.id`,
      shared,
    );
    halves.push(Prisma.sql`(
      SELECT found.id, found.created_at
        FROM unnest(${clubs}::uuid[]) AS club(id)
       CROSS JOIN LATERAL ${ofClub} AS found)`);
  }
  if (halves.length === 0) return null;
  return Prisma.sql`
    SELECT id::text AS id, created_at AS "createdAt"
      FROM (${Prisma.join(halves, ' UNION ALL ')}) AS feed
     ORDER BY created_at DESC, id DESC
     LIMIT ${FEED_PAGE_SIZE + 1}`;
}

/** The newest posts that match, enough to fill a page. */
function newest(whose: Prisma.Sql, shared: Prisma.Sql[]): Prisma.Sql {
  return Prisma.sql`(
    SELECT p.id, p.created_at FROM post p
     WHERE ${Prisma.join([whose, ...shared], ' AND ')}
     ORDER BY p.created_at DESC, p.id DESC
     LIMIT ${FEED_PAGE_SIZE + 1})`;
}

function sharedConditions(
  filters: Filters,
  cursor: FeedCursor | null,
  now: Date,
): Prisma.Sql[] {
  const conditions: Prisma.Sql[] = [];
  if (filters.category) {
    conditions.push(Prisma.sql`p.category = ${filters.category}`);
  }
  if (filters.authorId) {
    conditions.push(Prisma.sql`p.author_user_id = ${filters.authorId}::uuid`);
  }
  if (filters.organizationId) {
    conditions.push(Prisma.sql`(
      p.author_organization_id = ${filters.organizationId}::uuid
      OR EXISTS (SELECT 1 FROM affiliation a
                  WHERE a.user_id = p.author_user_id
                    AND a.organization_id = ${filters.organizationId}::uuid))`);
  }
  if (filters.since) {
    const from = new Date(now.getTime() - SINCE_DAYS[filters.since] * DAY_MS);
    conditions.push(Prisma.sql`p.created_at >= ${from}::timestamptz`);
  }
  if (cursor) {
    conditions.push(
      Prisma.sql`(p.created_at, p.id) < (${cursor.at}::timestamptz, ${cursor.id}::uuid)`,
    );
  }
  return conditions;
}
