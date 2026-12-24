import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  clubListRequestSchema,
  joinPolicySchema,
  workspaceKindSchema,
  type ClubCardResponse,
  type ClubCreateBody,
  type ClubDetailResponse,
  type ClubListResponse,
  type ClubUpdateBody,
} from '@repo/contracts';
import type { Prisma } from '@repo/db';
import type { z } from 'zod';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { PrismaService } from '../database/prisma.service';
import { ResearchersService } from '../researchers/researchers.service';
import { JoinRequestsService } from './join-requests.service';
import { ratingAverage, rateBlockedReason, slugFromName } from './club-rules';

export type ClubListQuery = z.output<typeof clubListRequestSchema>;

// The public directory card: workspace columns and a member count, never
// papers, notes or anything else private (PROJECT_CONTEXT.md §5.5). These
// reads span workspaces on purpose, so they do not go through forWorkspace.
const cardSelect = {
  id: true,
  slug: true,
  name: true,
  kind: true,
  description: true,
  city: true,
  cadence: true,
  joinPolicy: true,
  ratingCount: true,
  ratingSum: true,
  rankScore: true,
  _count: { select: { memberships: true } },
} satisfies Prisma.WorkspaceSelect;
type CardRow = Prisma.WorkspaceGetPayload<{ select: typeof cardSelect }>;

const ORDER: Record<
  ClubListQuery['sort'],
  Prisma.WorkspaceOrderByWithRelationInput[]
> = {
  score: [{ rankScore: 'desc' }, { createdAt: 'desc' }],
  members: [{ memberships: { _count: 'desc' } }, { rankScore: 'desc' }],
  newest: [{ createdAt: 'desc' }],
};

const SLUG_ATTEMPTS = 5;

@Injectable()
export class ClubsService {
  private readonly logger = new Logger(ClubsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly researchers: ResearchersService,
    private readonly joinRequests: JoinRequestsService,
  ) {}

  /** The club directory: public cards, filtered and sorted. */
  async list(query: ClubListQuery, userId: string): Promise<ClubListResponse> {
    const platformAverage = await this.platformAverage();
    // Topics arrive with task-25: until then no club has a subtopic
    if (query.subtopic) return { clubs: [], total: 0, platformAverage };

    const where: Prisma.WorkspaceWhereInput = {
      ...(query.q && {
        OR: [
          { name: { contains: query.q, mode: 'insensitive' } },
          { description: { contains: query.q, mode: 'insensitive' } },
        ],
      }),
      ...(query.joinPolicy && { joinPolicy: query.joinPolicy }),
      ...(query.joinable && {
        memberships: { none: { userId } },
        NOT: { joinPolicy: 'INVITE_ONLY' },
      }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.workspace.findMany({
        where,
        select: cardSelect,
        orderBy: [...ORDER[query.sort], { id: 'asc' }],
        take: query.limit,
      }),
      this.prisma.workspace.count({ where }),
    ]);
    return { clubs: rows.map(toCard), total, platformAverage };
  }

  /** One club's public page, with the caller's place in it. */
  async detail(slug: string, userId: string): Promise<ClubDetailResponse> {
    const row = await this.prisma.workspace.findUnique({
      where: { slug },
      select: {
        ...cardSelect,
        claritySum: true,
        clarityCount: true,
        activitySum: true,
        activityCount: true,
        mentorshipSum: true,
        mentorshipCount: true,
        founder: { select: { id: true, name: true } },
        organization: { select: { name: true } },
      },
    });
    if (!row) throw new NotFoundException('Club not found.');

    const membership = await this.prisma.membership.findUnique({
      where: { workspaceId_userId: { workspaceId: row.id, userId } },
      select: { role: true },
    });
    const myRole = membership?.role ?? null;
    // The caller's own rating, for the edit form: a member can read their row
    const myRating =
      myRole === null
        ? null
        : await this.prisma.forWorkspace(row.id, userId, (tx) =>
            tx.clubRating.findFirst({
              where: { userId },
              select: {
                stars: true,
                clarity: true,
                activity: true,
                mentorship: true,
                review: true,
              },
            }),
          );
    return {
      ...toCard(row),
      founder: row.founder,
      institution: row.organization?.name ?? null,
      subScores: {
        clarity: ratingAverage(row.clarityCount, row.claritySum),
        activity: ratingAverage(row.activityCount, row.activitySum),
        mentorship: ratingAverage(row.mentorshipCount, row.mentorshipSum),
      },
      myRole,
      hasPendingJoinRequest:
        myRole === null && (await this.joinRequests.pendingFor(row.id, userId)),
      myRating,
      rateBlockedReason: rateBlockedReason(myRole, row.founder?.id === userId),
    };
  }

  /**
   * A new club, with its creator as ADMIN, written in one transaction so a
   * club never exists without an admin. A taken slug gets a short suffix.
   */
  async create(userId: string, body: ClubCreateBody) {
    if (!(await this.researchers.isVisible(userId))) {
      throw new ForbiddenException(
        'Finish your profile before creating a club.',
      );
    }
    const base = slugFromName(body.name);
    for (let attempt = 0; attempt < SLUG_ATTEMPTS; attempt++) {
      const slug = attempt === 0 ? base : `${base}-${randomUUID().slice(0, 6)}`;
      try {
        const club = await this.prisma.forNewWorkspace(userId, {
          ...body,
          slug,
          kind: 'CLUB',
        });
        this.logger.log(`club ${club.id} (${club.slug}) created by ${userId}`);
        return this.detail(club.slug, userId);
      } catch (error) {
        if ((error as { code?: string }).code !== 'P2002') throw error;
      }
    }
    throw new ConflictException('Could not find a free address for this club.');
  }

  /**
   * An admin edits the club's settings; a field left out keeps its value. The
   * slug never changes, so links to a renamed club still work. Requests and
   * invitations are not touched: a new join policy applies to who asks next.
   */
  async update(
    scope: WorkspaceScope,
    body: ClubUpdateBody,
  ): Promise<ClubDetailResponse> {
    const club = await this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      async (tx) => {
        await tx.workspace.updateMany({ data: body });
        return tx.workspace.findFirst({ select: { slug: true } });
      },
    );
    // Deleted between the guard's check and this write
    if (!club) throw new NotFoundException('Club not found.');
    this.logger.log(
      `user ${scope.userId} changed ${Object.keys(body).join(', ')} of workspace ${scope.workspaceId}`,
    );
    return this.detail(club.slug, scope.userId);
  }

  /** C in the Bayesian score: the mean of every club rating. */
  private async platformAverage(): Promise<number> {
    const { _sum } = await this.prisma.workspace.aggregate({
      _sum: { ratingCount: true, ratingSum: true },
    });
    return ratingAverage(_sum.ratingCount ?? 0, _sum.ratingSum ?? 0) ?? 0;
  }
}

function toCard(row: CardRow): ClubCardResponse {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    kind: workspaceKindSchema.parse(row.kind),
    description: row.description,
    subtopics: [], // task-25
    city: row.city,
    cadence: row.cadence,
    joinPolicy: joinPolicySchema.parse(row.joinPolicy),
    memberCount: row._count.memberships,
    ratingCount: row.ratingCount,
    ratingAverage: ratingAverage(row.ratingCount, row.ratingSum),
    score: row.rankScore,
  };
}
