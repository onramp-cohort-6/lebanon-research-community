import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type {
  ClubSessionCreateBody,
  ClubSessionListResponse,
  ClubSessionResponse,
  ClubSessionUpdateBody,
} from '@repo/contracts';
import type { Prisma } from '@repo/db';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { PrismaService } from '../database/prisma.service';
import type { WorkspaceTx } from '../database/workspace-scope';
import {
  assertCanHost,
  assertFutureStart,
  upcomingSince,
} from './session-rules';

const sessionSelect = {
  id: true,
  title: true,
  startsAt: true,
  location: true,
  meetingUrl: true,
  host: { select: { id: true, name: true } },
  workspace: { select: { id: true, slug: true, name: true } },
} satisfies Prisma.ClubSessionSelect;
type SessionRow = Prisma.ClubSessionGetPayload<{
  select: typeof sessionSelect;
}>;

const soonestFirst = [
  { startsAt: 'asc' },
  { id: 'asc' },
] satisfies Prisma.ClubSessionOrderByWithRelationInput[];

// A ceiling, not a page: no club plans this many meetings ahead
const MAX_SESSIONS = 100;

/** A club's meetings (task-32). */
@Injectable()
export class ClubSessionsService {
  private readonly logger = new Logger(ClubSessionsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** The workspace's upcoming sessions, soonest first. */
  async list(scope: WorkspaceScope): Promise<ClubSessionListResponse> {
    const rows = await this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      (tx) =>
        tx.clubSession.findMany({
          where: { startsAt: { gte: upcomingSince(new Date()) } },
          select: sessionSelect,
          orderBy: soonestFirst,
          take: MAX_SESSIONS,
        }),
    );
    return { sessions: rows.map(toResponse) };
  }

  /**
   * The caller's upcoming sessions in every club and lab they belong to. A
   * cross-workspace read by their own userId, like "my workspaces"
   * (AGENTS.md), so it does not go through forWorkspace. It runs in forUser:
   * row-level security shows a session only to its club's members (task-26).
   */
  async mine(userId: string): Promise<ClubSessionListResponse> {
    const rows = await this.prisma.forUser(userId, (tx) =>
      tx.clubSession.findMany({
        where: {
          startsAt: { gte: upcomingSince(new Date()) },
          workspace: { memberships: { some: { userId } } },
        },
        select: sessionSelect,
        orderBy: soonestFirst,
        take: MAX_SESSIONS,
      }),
    );
    return { sessions: rows.map(toResponse) };
  }

  /** Schedules a session. The route is for moderators and admins. */
  async create(
    scope: WorkspaceScope,
    body: ClubSessionCreateBody,
  ): Promise<ClubSessionResponse> {
    const startsAt = new Date(body.startsAt);
    assertFutureStart(startsAt, new Date());
    const row = await this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      async (tx) => {
        await this.checkHost(tx, body.hostId);
        return tx.clubSession.create({
          data: { ...body, startsAt, workspaceId: scope.workspaceId },
          select: sessionSelect,
        });
      },
    );
    this.logger.log(
      `session ${row.id} scheduled in workspace ${scope.workspaceId} by ${scope.userId}`,
    );
    return toResponse(row);
  }

  /**
   * Replaces a session's details. The time and the host are checked only when
   * they change, so a running session, or one whose host is no longer a
   * moderator, can still have its room corrected.
   */
  async update(
    scope: WorkspaceScope,
    sessionId: string,
    body: ClubSessionUpdateBody,
  ): Promise<ClubSessionResponse> {
    const startsAt = new Date(body.startsAt);
    const row = await this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      async (tx) => {
        const current = await tx.clubSession.findFirst({
          where: { id: sessionId },
          select: { startsAt: true, hostId: true },
        });
        if (!current) throw new NotFoundException('Session not found.');
        assertFutureStart(startsAt, new Date(), current.startsAt);
        if (body.hostId !== current.hostId) {
          await this.checkHost(tx, body.hostId);
        }
        return tx.clubSession.update({
          where: { id: sessionId },
          data: { ...body, startsAt },
          select: sessionSelect,
        });
      },
    );
    this.logger.log(
      `session ${sessionId} edited in workspace ${scope.workspaceId} by ${scope.userId}`,
    );
    return toResponse(row);
  }

  private async checkHost(tx: WorkspaceTx, hostId: string): Promise<void> {
    const membership = await tx.membership.findFirst({
      where: { userId: hostId },
      select: { role: true },
    });
    assertCanHost(membership?.role);
  }
}

function toResponse(row: SessionRow): ClubSessionResponse {
  return {
    ...row,
    startsAt: row.startsAt.toISOString(),
    focusPaper: null, // arrives with the club library (task-17)
  };
}
