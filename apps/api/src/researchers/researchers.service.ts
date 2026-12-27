import {
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Prisma } from '@repo/db';
import type {
  ConnectionStatus,
  ResearcherListQuery,
  ResearcherListResponse,
  ResearcherProfileResponse,
  ResearcherSummaryResponse,
} from '@repo/contracts';
import { PrismaService } from '../database/prisma.service';
import { AchievementsService } from '../achievements/achievements.service';
import {
  sortedPair,
  statusFor,
  type PairRow,
} from '../connections/connection-rules';
import type { SearchEngine } from '../search/search-engine';
import {
  MAX_RESULTS,
  MORE_UNAVAILABLE,
  SEARCH_ENGINE,
} from '../search/search.constants';
import { SUBTOPIC_ORDER, subtopicIds } from '../topics/subtopic-slugs';
import {
  DIRECTORY_PAGE_SIZE,
  afterCursor,
  decodeDirectoryCursor,
  directoryFilter,
  directoryWhere,
  encodeDirectoryCursor,
} from './directory-query';

const institution = { select: { id: true, name: true, shortName: true } };

const summarySelect = {
  id: true,
  name: true,
  profile: { select: { headline: true, city: true, isAbroad: true } },
  affiliations: {
    where: { isPrimary: true },
    select: { organization: institution },
    take: 1,
  },
  interests: {
    select: { subtopic: { select: { name: true } } },
    orderBy: SUBTOPIC_ORDER,
  },
} satisfies Prisma.UserSelect;

// Only people who finished the /welcome form are researchers others can see
const visible = { onboardedAt: { not: null } } satisfies Prisma.UserWhereInput;

/**
 * Public reads about researchers (PROJECT_CONTEXT.md 4.1): the directory
 * (task-10), the summary card used in lists, and the profile. A profile's
 * clubs come with task-6 and research interests with task-25. Researchers
 * belong to no workspace, so nothing here is tenant-scoped.
 */
@Injectable()
export class ResearchersService {
  private readonly logger = new Logger(ResearchersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly achievements: AchievementsService,
    @Inject(SEARCH_ENGINE) private readonly engine: SearchEngine | null,
  ) {}

  /**
   * One page of the directory, sorted by name, with the total matching; a
   * search shows the best match first.
   * Keyset paging on (name, id), so a page never repeats or skips someone.
   */
  async list(query: ResearcherListQuery): Promise<ResearcherListResponse> {
    const cursor = decodeDirectoryCursor(query.cursor);
    // An unknown slug is a 400, not an empty directory
    if (query.subtopic) await subtopicIds(this.prisma, [query.subtopic]);
    // A keyset cursor was made by PostgreSQL, which then finishes the list
    if (query.q && !(cursor && 'id' in cursor)) {
      const page = await this.search(query, query.q, cursor?.offset ?? 0);
      if (page) return page;
      // PostgreSQL has another order: its page two could repeat page one
      if (cursor) throw new ServiceUnavailableException(MORE_UNAVAILABLE);
    }
    const where = { AND: [visible, directoryWhere(query)] };
    const [found, total] = await Promise.all([
      this.prisma.user.findMany({
        where: {
          AND: [where, afterCursor(cursor && 'id' in cursor ? cursor : null)],
        },
        select: { id: true, name: true },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        take: DIRECTORY_PAGE_SIZE + 1,
      }),
      this.prisma.user.count({ where }),
    ]);
    const rows = found.slice(0, DIRECTORY_PAGE_SIZE);
    const last = rows.at(-1);
    return {
      researchers: await this.summaries(rows.map((r) => r.id)),
      total,
      nextCursor:
        found.length > DIRECTORY_PAGE_SIZE && last
          ? encodeDirectoryCursor({ name: last.name, id: last.id })
          : null,
    };
  }

  /**
   * One page of the best matches from Meilisearch (task-111), or null when
   * PostgreSQL must answer. `summaries` reads them from PostgreSQL and leaves
   * out anyone no longer visible.
   */
  private async search(
    filters: ResearcherListQuery,
    q: string,
    offset: number,
  ): Promise<ResearcherListResponse | null> {
    const found = await this.engine?.search({
      kind: 'PERSON',
      q,
      offset,
      limit: DIRECTORY_PAGE_SIZE + 1,
      filter: directoryFilter(filters),
    });
    if (!found) return null;
    const next = offset + DIRECTORY_PAGE_SIZE;
    return {
      researchers: await this.summaries(
        found.ids.slice(0, DIRECTORY_PAGE_SIZE),
      ),
      total: found.total,
      nextCursor:
        found.ids.length > DIRECTORY_PAGE_SIZE && next < MAX_RESULTS
          ? encodeDirectoryCursor({ offset: next })
          : null,
    };
  }

  /** 404 unless the id is a researcher others can see. */
  async assertVisible(id: string): Promise<void> {
    if (!(await this.isVisible(id)))
      throw new NotFoundException('Researcher not found');
  }

  /** True once the account has finished onboarding. */
  async isVisible(id: string): Promise<boolean> {
    const found = await this.prisma.user.findFirst({
      where: { id, ...visible },
      select: { id: true },
    });
    return found !== null;
  }

  async getProfile(
    viewerId: string,
    id: string,
  ): Promise<ResearcherProfileResponse> {
    const user = await this.prisma.user.findFirst({
      where: { id, ...visible },
      select: {
        ...summarySelect,
        profile: {
          select: {
            headline: true,
            city: true,
            isAbroad: true,
            bio: true,
            orcid: true,
            scholarUrl: true,
            websiteUrl: true,
          },
        },
        affiliations: {
          select: {
            organization: institution,
            title: true,
            isPrimary: true,
          },
          orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
        },
      },
    });
    if (!user) throw new NotFoundException('Researcher not found');

    const [summary] = await this.summaries([id]);
    const [achievements, connection, memberships] = await Promise.all([
      this.achievements.listPublic(id),
      this.connectionBetween(viewerId, id),
      // Directory information only (task-6): which clubs, never what is in them
      this.prisma.membership.findMany({
        where: { userId: id },
        select: { workspace: { select: { id: true, slug: true, name: true } } },
        orderBy: { joinedAt: 'asc' },
      }),
    ]);
    this.logger.log(`profile ${id} read by ${viewerId}`);
    return {
      ...(summary as ResearcherSummaryResponse),
      bio: user.profile?.bio ?? null,
      orcid: user.profile?.orcid ?? null,
      scholarUrl: user.profile?.scholarUrl ?? null,
      website: user.profile?.websiteUrl ?? null,
      affiliations: user.affiliations.map((a) => ({
        institution: a.organization,
        role: a.title ?? '',
        isPrimary: a.isPrimary,
      })),
      achievements,
      clubs: memberships.map((m) => m.workspace),
      ...connection,
    };
  }

  /**
   * The viewer's relationship to another researcher, as the profile shows it,
   * and the request to answer when that person asked the viewer.
   */
  async connectionBetween(
    viewerId: string,
    id: string,
  ): Promise<{
    connectionStatus: ConnectionStatus;
    connectionRequestId: string | null;
  }> {
    if (viewerId === id)
      return { connectionStatus: 'SELF', connectionRequestId: null };
    const [userLowId, userHighId] = sortedPair(viewerId, id);
    const row = await this.prisma.connection.findUnique({
      where: { userLowId_userHighId: { userLowId, userHighId } },
      select: {
        id: true,
        requesterId: true,
        status: true,
        respondedAt: true,
        withdrawnAt: true,
      },
    });
    const connectionStatus = statusFor(
      viewerId,
      row as PairRow | null,
      new Date(),
    );
    return {
      connectionStatus,
      connectionRequestId:
        connectionStatus === 'PENDING_RECEIVED' && row ? row.id : null,
    };
  }

  /** Summary cards, in the order of `ids`; ids that are not visible are left out. */
  async summaries(ids: string[]): Promise<ResearcherSummaryResponse[]> {
    if (ids.length === 0) return [];
    const [users, verified, connections] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: ids }, ...visible },
        select: summarySelect,
      }),
      this.verifiedAchievementCounts(ids),
      this.connectionCounts(ids),
    ]);
    const byId = new Map(users.map((u) => [u.id, u]));
    return ids.flatMap((id) => {
      const u = byId.get(id);
      if (!u) return [];
      return [
        {
          id: u.id,
          name: u.name,
          headline: u.profile?.headline ?? '',
          city: u.profile?.city ?? '',
          isAbroad: u.profile?.isAbroad ?? false,
          primaryAffiliation: u.affiliations[0]?.organization ?? null,
          fields: u.interests.map((i) => i.subtopic.name),
          verifiedAchievementCount: verified.get(id) ?? 0,
          connectionCount: connections.get(id) ?? 0,
        },
      ];
    });
  }

  /** Each person's number of verified achievements; people with none are absent. */
  async verifiedAchievementCounts(ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.achievement.groupBy({
      by: ['userId'],
      where: { userId: { in: ids }, status: 'VERIFIED' },
      _count: { _all: true },
    });
    return new Map(rows.map((row) => [row.userId, row._count._all]));
  }

  /** Each person's number of connections (accepted only). */
  async connectionCounts(ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.$queryRaw<{ id: string; n: number }[]>`
      SELECT u.id::text AS id, count(c.id)::int AS n
      FROM unnest(${ids}::uuid[]) AS u(id)
      JOIN "public"."connection" c
        ON c.status = 'ACCEPTED'
       AND (c.user_low_id = u.id OR c.user_high_id = u.id)
      GROUP BY u.id`;
    return new Map(rows.map((r) => [r.id, r.n]));
  }

  /** For each of `others`, how many people are connected to both them and `me`. */
  async mutualCounts(
    me: string,
    others: string[],
  ): Promise<Map<string, number>> {
    if (others.length === 0) return new Map();
    const rows = await this.prisma.$queryRaw<{ id: string; n: number }[]>`
      WITH mine AS (
        SELECT CASE WHEN c.user_low_id = ${me}::uuid
                    THEN c.user_high_id ELSE c.user_low_id END AS id
        FROM "public"."connection" c
        WHERE c.status = 'ACCEPTED'
          AND (c.user_low_id = ${me}::uuid OR c.user_high_id = ${me}::uuid)
      )
      SELECT o.id::text AS id, count(*)::int AS n
      FROM unnest(${others}::uuid[]) AS o(id)
      JOIN "public"."connection" c
        ON c.status = 'ACCEPTED'
       AND (c.user_low_id = o.id OR c.user_high_id = o.id)
      JOIN mine m
        ON m.id = CASE WHEN c.user_low_id = o.id
                       THEN c.user_high_id ELSE c.user_low_id END
      GROUP BY o.id`;
    return new Map(rows.map((r) => [r.id, r.n]));
  }
}
