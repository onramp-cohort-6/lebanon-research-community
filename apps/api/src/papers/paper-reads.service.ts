import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  WorkspacePaperListResponse,
  WorkspacePaperResponse,
} from '@repo/contracts';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { PrismaService } from '../database/prisma.service';
import { paperInclude, paperOmit, toResponse } from './papers.service';

const READING_LIMIT = 4;

/** Which papers a member opened last (task-18). */
@Injectable()
export class PaperReadsService {
  constructor(private readonly prisma: PrismaService) {}

  /** The caller opened this paper now. */
  async record(scope: WorkspaceScope, workspacePaperId: string): Promise<void> {
    const { workspaceId, userId } = scope;
    await this.prisma.forWorkspace(workspaceId, userId, async (tx) => {
      const paper = await tx.workspacePaper.findFirst({
        where: { id: workspacePaperId },
        select: { id: true },
      });
      if (!paper) {
        throw new NotFoundException('Paper not found in this library.');
      }
      const { count } = await tx.paperRead.updateMany({
        where: { workspacePaperId, userId },
        data: { lastReadAt: new Date() },
      });
      if (count > 0) return;
      // skipDuplicates: the same paper opened in two tabs at once is one row
      await tx.paperRead.createMany({
        data: [{ workspaceId, workspacePaperId, userId }],
        skipDuplicates: true,
      });
    });
  }

  /**
   * The papers the caller opened last, across the clubs they are still in. A
   * cross-workspace read by their own userId, like "my sessions" (AGENTS.md),
   * so it runs in forUser. It reads only which papers: a library is readable
   * only in its own workspace's scope, so each club's papers come from there
   * (at most READING_LIMIT clubs).
   */
  async mine(userId: string): Promise<WorkspacePaperListResponse> {
    const reads = await this.prisma.forUser(userId, (tx) =>
      tx.paperRead.findMany({
        where: { userId, workspace: { memberships: { some: { userId } } } },
        select: { workspaceId: true, workspacePaperId: true },
        orderBy: [{ lastReadAt: 'desc' }, { workspacePaperId: 'asc' }],
        take: READING_LIMIT,
      }),
    );
    const byId = new Map<string, WorkspacePaperResponse>();
    for (const workspaceId of new Set(reads.map((r) => r.workspaceId))) {
      const rows = await this.prisma.forWorkspace(workspaceId, userId, (tx) =>
        tx.workspacePaper.findMany({
          where: { id: { in: reads.map((r) => r.workspacePaperId) } },
          include: paperInclude,
          omit: paperOmit,
        }),
      );
      for (const row of rows) byId.set(row.id, toResponse(row));
    }
    // One removed between the two reads is simply left out
    const papers = reads.flatMap((r) => byId.get(r.workspacePaperId) ?? []);
    return { papers, total: papers.length };
  }
}
