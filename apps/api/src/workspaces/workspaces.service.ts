import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  workspaceKindSchema,
  type MemberListResponse,
  type MembershipRole,
  type WorkspaceListResponse,
  type WorkspaceSummaryResponse,
} from '@repo/contracts';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { PrismaService } from '../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ResearchersService } from '../researchers/researchers.service';
import { assertKeepsAnAdmin } from './member-rules';

const ROLE_PHRASE: Record<MembershipRole, string> = {
  MEMBER: 'a member',
  MODERATOR: 'a moderator',
  ADMIN: 'an admin',
};

// Reads inside one workspace. Every query goes through forWorkspace, so the
// workspace filter is applied by the scope, not repeated here.
@Injectable()
export class WorkspacesService {
  private readonly logger = new Logger(WorkspacesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly researchers: ResearchersService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * The caller's clubs and labs with their role in each (the switcher). Read
   * by their own userId across workspaces, the one cross-workspace read of
   * memberships AGENTS.md allows.
   */
  async mine(userId: string): Promise<WorkspaceListResponse> {
    const rows = await this.prisma.membership.findMany({
      where: { userId },
      select: {
        role: true,
        workspace: { select: { id: true, slug: true, name: true, kind: true } },
      },
      orderBy: { workspace: { name: 'asc' } },
    });
    return {
      workspaces: rows.map(({ role, workspace }) => ({
        ...workspace,
        kind: workspaceKindSchema.parse(workspace.kind),
        role,
      })),
    };
  }

  /** The workspace the caller is in, with their role (the switcher entry). */
  async summary(scope: WorkspaceScope): Promise<WorkspaceSummaryResponse> {
    const workspace = await this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      (tx) =>
        tx.workspace.findFirst({
          select: { id: true, slug: true, name: true, kind: true },
        }),
    );
    // Deleted between the guard's check and this read
    if (!workspace) throw new NotFoundException('Workspace not found.');
    return {
      ...workspace,
      kind: workspaceKindSchema.parse(workspace.kind),
      role: scope.role,
    };
  }

  /**
   * The members, admins first, then by join date. For an admin it also holds
   * the waiting join requests, oldest first, with each person's verified
   * achievements and the connections they share with the admin; for anyone
   * else `joinRequests` is empty.
   */
  async members(scope: WorkspaceScope): Promise<MemberListResponse> {
    const isAdmin = scope.role === 'ADMIN';
    const { rows, requests } = await this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      async (tx) => ({
        rows: await tx.membership.findMany({
          orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
          select: {
            role: true,
            joinedAt: true,
            user: {
              select: {
                id: true,
                name: true,
                profile: { select: { headline: true } },
              },
            },
          },
        }),
        // Started from the tenant table: a public model never reads tenant rows
        requests: isAdmin
          ? await tx.joinRequest.findMany({
              where: { status: 'PENDING' },
              orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
              select: {
                id: true,
                message: true,
                createdAt: true,
                user: {
                  select: {
                    id: true,
                    name: true,
                    profile: { select: { headline: true } },
                  },
                },
              },
            })
          : [],
      }),
    );

    // Public data about the people, read once for all of them
    const ids = requests.map((request) => request.user.id);
    const [verified, mutual] = await Promise.all([
      this.researchers.verifiedAchievementCounts(ids),
      this.researchers.mutualCounts(scope.userId, ids),
    ]);
    return {
      members: rows.map((row) => ({
        user: {
          id: row.user.id,
          name: row.user.name,
          headline: row.user.profile?.headline ?? '',
        },
        role: row.role,
        joinedAt: row.joinedAt.toISOString(),
      })),
      joinRequests: requests.map((request) => ({
        id: request.id,
        user: {
          id: request.user.id,
          name: request.user.name,
          headline: request.user.profile?.headline ?? '',
        },
        message: request.message,
        verifiedAchievementCount: verified.get(request.user.id) ?? 0,
        mutualConnectionCount: mutual.get(request.user.id) ?? 0,
        createdAt: request.createdAt.toISOString(),
      })),
    };
  }

  /**
   * An admin changes a member's role. A club always keeps an admin: the admin
   * rows are locked before they are counted, so two admins demoting each
   * other at once cannot both pass the check.
   */
  async changeRole(
    scope: WorkspaceScope,
    userId: string,
    role: MembershipRole,
  ): Promise<void> {
    let notificationId: string | null = null;
    await this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      async (tx) => {
        // Raw SQL is not scoped by forWorkspace, so it filters workspace_id
        // itself. FOR UPDATE makes a second admin's change wait here; once the
        // first commits, Read Committed re-checks the locked rows' WHERE.
        const admins = await tx.$queryRaw<{ user_id: string }[]>`
          SELECT user_id::text AS user_id FROM "public"."membership"
          WHERE workspace_id = ${scope.workspaceId}::uuid AND role = 'ADMIN'
          FOR UPDATE`;

        const target = await tx.membership.findFirst({
          where: { userId },
          select: { role: true },
        });
        if (!target) throw new NotFoundException('Member not found.');
        if (target.role === role) return;
        assertKeepsAnAdmin(target.role, role, admins.length);

        const { count } = await tx.membership.updateMany({
          where: { userId },
          data: { role },
        });
        if (count === 0) throw new NotFoundException('Member not found.');

        // Nobody is told of a change they made themselves
        if (userId === scope.userId) return;
        const club = await tx.workspace.findFirst({
          select: { name: true, slug: true },
        });
        if (!club) throw new NotFoundException('Workspace not found.');
        notificationId = await this.notifications.create(tx, {
          userId,
          workspaceId: scope.workspaceId,
          kind: 'ROLE_CHANGED',
          text: `You are now ${ROLE_PHRASE[role]} of ${club.name}`,
          href: `/clubs/${club.slug}`,
          key: `role:${scope.workspaceId}:${userId}:${new Date().toISOString()}`,
          email: true,
        });
      },
    );
    await this.notifications.dispatch([notificationId], scope.workspaceId);
    this.logger.log(
      `user ${scope.userId} made ${userId} ${role} in workspace ${scope.workspaceId}`,
    );
  }
}
