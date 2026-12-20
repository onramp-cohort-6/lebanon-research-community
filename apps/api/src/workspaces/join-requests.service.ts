import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type {
  JoinRequestCreateRequest,
  JoinRequestReviewRequest,
} from '@repo/contracts';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { PrismaService } from '../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ResearchersService } from '../researchers/researchers.service';
import { planJoin } from './join-rules';
import { canUndoApproval } from './member-rules';

const isUniqueViolation = (error: unknown) =>
  (error as { code?: string }).code === 'P2002';

/**
 * Joining a club (task-13): an open club takes the caller as a member, an
 * approval club files a request its admins decide. Every read and write of
 * membership and join_request goes through forWorkspace; only the slug lookup
 * is a public read of `workspace`, as in ClubsService.detail.
 */
@Injectable()
export class JoinRequestsService {
  private readonly logger = new Logger(JoinRequestsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly researchers: ResearchersService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Joins an open club, or asks to join one that approves its members. */
  async join(
    slug: string,
    userId: string,
    body: JoinRequestCreateRequest,
  ): Promise<void> {
    const club = await this.club(slug);
    if (!(await this.researchers.isVisible(userId))) {
      throw new ForbiddenException(
        'Finish your profile before joining a club.',
      );
    }
    const message = body.message?.trim() || null;

    const notified: (string | null)[] = [];
    const plan = await this.prisma.forWorkspace(club.id, userId, async (tx) => {
      // One statement, so one snapshot under READ COMMITTED: an approval
      // committing between two reads could make a member file a new request.
      // Raw SQL is not scoped by forWorkspace, so it filters by workspace_id.
      const [state] = await tx.$queryRaw<
        { isMember: boolean; hasPending: boolean }[]
      >`
        SELECT
          EXISTS (SELECT 1 FROM "public"."membership"
                  WHERE workspace_id = ${club.id}::uuid
                    AND user_id = ${userId}::uuid) AS "isMember",
          EXISTS (SELECT 1 FROM "public"."join_request"
                  WHERE workspace_id = ${club.id}::uuid
                    AND user_id = ${userId}::uuid
                    AND status = 'PENDING') AS "hasPending"`;
      // Two EXISTS always return one row
      if (!state) throw new Error('join state query returned no row');
      const next = planJoin(club.joinPolicy, state);
      // A double click passes the reads twice: the database refuses the second
      // write, and it gets the answer planJoin would have given
      try {
        if (next === 'JOIN') {
          await tx.membership.create({
            data: { workspaceId: club.id, userId, role: 'MEMBER' },
          });
        } else {
          const request = await tx.joinRequest.create({
            data: { workspaceId: club.id, userId, message, status: 'PENDING' },
            select: { id: true },
          });
          // In the same transaction: the request and its notices stand or fall together
          const person = await tx.user.findUnique({
            where: { id: userId },
            select: { name: true },
          });
          const admins = await tx.membership.findMany({
            where: { role: 'ADMIN' },
            select: { userId: true },
          });
          for (const admin of admins) {
            notified.push(
              await this.notifications.create(tx, {
                userId: admin.userId,
                workspaceId: club.id,
                kind: 'JOIN_REQUEST',
                text: `${person?.name || 'Someone'} asked to join ${club.name}`,
                href: `/w/${club.slug}?tab=members`,
                key: `join-request:${request.id}:${admin.userId}`,
                email: true,
              }),
            );
          }
        }
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        throw new ConflictException(
          next === 'JOIN'
            ? 'You are already a member of this club.'
            : 'Your request to join is already waiting.',
        );
      }
      return next;
    });
    await this.notifications.dispatch(notified, club.id);
    this.logger.log(
      plan === 'JOIN'
        ? `user ${userId} joined workspace ${club.id}`
        : `user ${userId} asked to join workspace ${club.id}`,
    );
  }

  /** Withdraws the caller's waiting request by deleting it. */
  async cancel(slug: string, userId: string): Promise<void> {
    const club = await this.club(slug);
    const { count } = await this.prisma.forWorkspace(club.id, userId, (tx) =>
      tx.joinRequest.deleteMany({ where: { userId, status: 'PENDING' } }),
    );
    if (count === 0) {
      throw new NotFoundException('You have no request waiting for this club.');
    }
    this.logger.log(`user ${userId} cancelled the request to ${club.id}`);
  }

  /**
   * An admin approves or rejects a waiting request. The decision is written
   * only while the request is still PENDING, so two admins cannot both decide
   * it; approving also makes the person a member.
   */
  async review(
    scope: WorkspaceScope,
    requestId: string,
    body: JoinRequestReviewRequest,
  ): Promise<void> {
    const approve = body.decision === 'APPROVE';
    const decidedAt = new Date();
    let notificationId: string | null = null;
    const personId = await this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      async (tx) => {
        const request = await tx.joinRequest.findFirst({
          where: { id: requestId, status: 'PENDING' },
          select: { userId: true },
        });
        if (!request) throw new NotFoundException('Join request not found.');

        const { count } = await tx.joinRequest.updateMany({
          where: { id: requestId, status: 'PENDING' },
          data: {
            status: approve ? 'APPROVED' : 'REJECTED',
            decidedById: scope.userId,
            decidedAt,
          },
        });
        // Decided by someone else since the read above
        if (count === 0) throw new NotFoundException('Join request not found.');

        if (approve) {
          const member = await tx.membership.findFirst({
            where: { userId: request.userId },
            select: { userId: true },
          });
          if (!member) {
            await tx.membership.create({
              data: {
                workspaceId: scope.workspaceId,
                userId: request.userId,
                role: 'MEMBER',
              },
            });
          }
        }
        const club = await tx.workspace.findFirst({
          select: { name: true, slug: true },
        });
        // The club is in scope, so it exists unless deleted a moment ago
        if (!club) throw new NotFoundException('Workspace not found.');
        notificationId = await this.notifications.create(tx, {
          userId: request.userId,
          workspaceId: scope.workspaceId,
          kind: approve ? 'JOIN_APPROVED' : 'JOIN_REFUSED',
          text: approve
            ? `Your request to join ${club.name} was approved`
            : `Your request to join ${club.name} was not accepted`,
          href: `/clubs/${club.slug}`,
          key: `join-decision:${requestId}:${decidedAt.toISOString()}`,
          email: true,
        });
        return request.userId;
      },
    );
    await this.notifications.dispatch([notificationId], scope.workspaceId);
    this.logger.log(
      `user ${scope.userId} ${approve ? 'approved' : 'rejected'} request ${requestId} of user ${personId} in workspace ${scope.workspaceId}`,
    );
  }

  /**
   * An admin puts an approval made in the last 15 minutes back in the queue.
   * It is for a misclick: it only works while the person is still a plain
   * member, so a role someone was given since is never taken away here.
   */
  async undoApproval(scope: WorkspaceScope, requestId: string): Promise<void> {
    const now = new Date();
    const personId = await this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      async (tx) => {
        const request = await tx.joinRequest.findFirst({
          where: { id: requestId, status: 'APPROVED' },
          select: { userId: true, decidedAt: true },
        });
        if (!request?.decidedAt) {
          throw new NotFoundException('Join request not found.');
        }
        if (!canUndoApproval(request.decidedAt, now)) {
          throw new ConflictException(
            'An approval can only be undone within 15 minutes.',
          );
        }

        const { count } = await tx.membership.deleteMany({
          where: { userId: request.userId, role: 'MEMBER' },
        });
        if (count === 0) {
          throw new ConflictException(
            'Only someone who is still a plain member can be put back in the queue.',
          );
        }

        // Throwing below rolls the delete back. P2002: the person asked again
        // since, and one waiting request per club is the database's rule.
        try {
          const back = await tx.joinRequest.updateMany({
            where: { id: requestId, status: 'APPROVED' },
            data: { status: 'PENDING', decidedById: null, decidedAt: null },
          });
          // Undone by someone else since the read above
          if (back.count === 0) {
            throw new NotFoundException('Join request not found.');
          }
        } catch (error) {
          if (!isUniqueViolation(error)) throw error;
          throw new ConflictException(
            'This person has already asked to join again.',
          );
        }
        return request.userId;
      },
    );
    this.logger.log(
      `user ${scope.userId} undid the approval of request ${requestId} (user ${personId}) in workspace ${scope.workspaceId}`,
    );
  }

  /** True while the caller has a request waiting in this club. */
  async pendingFor(workspaceId: string, userId: string): Promise<boolean> {
    const pending = await this.prisma.forWorkspace(workspaceId, userId, (tx) =>
      tx.joinRequest.findFirst({
        where: { userId, status: 'PENDING' },
        select: { id: true },
      }),
    );
    return pending !== null;
  }

  private async club(slug: string) {
    const club = await this.prisma.workspace.findUnique({
      where: { slug },
      select: { id: true, slug: true, name: true, joinPolicy: true },
    });
    if (!club) throw new NotFoundException('Club not found.');
    return club;
  }
}
