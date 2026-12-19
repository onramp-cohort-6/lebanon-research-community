import { Injectable, NotFoundException } from '@nestjs/common';
import {
  workspaceKindSchema,
  type MemberListResponse,
  type WorkspaceListResponse,
  type WorkspaceSummaryResponse,
} from '@repo/contracts';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { PrismaService } from '../database/prisma.service';

// Reads inside one workspace. Every query goes through forWorkspace, so the
// workspace filter is applied by the scope, not repeated here.
@Injectable()
export class WorkspacesService {
  constructor(private readonly prisma: PrismaService) {}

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
   * The members, admins first, then by join date. Join requests arrive with
   * task-13 and their queue with task-15, so the list has none yet.
   */
  async members(scope: WorkspaceScope): Promise<MemberListResponse> {
    const rows = await this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      (tx) =>
        tx.membership.findMany({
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
    );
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
      joinRequests: [],
    };
  }
}
