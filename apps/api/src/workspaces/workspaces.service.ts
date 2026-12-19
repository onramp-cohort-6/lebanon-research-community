import { Injectable, NotFoundException } from '@nestjs/common';
import {
  workspaceKindSchema,
  type MemberListResponse,
  type WorkspaceListResponse,
  type WorkspaceSummaryResponse,
} from '@repo/contracts';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { PrismaService } from '../database/prisma.service';
import { ResearchersService } from '../researchers/researchers.service';

// Reads inside one workspace. Every query goes through forWorkspace, so the
// workspace filter is applied by the scope, not repeated here.
@Injectable()
export class WorkspacesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly researchers: ResearchersService,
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
}
