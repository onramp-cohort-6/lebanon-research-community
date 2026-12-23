import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  PaperChatListResponse,
  PaperChatResponse,
  SummaryPoint,
} from '@repo/contracts';
import type { WorkspaceScope } from '../../auth/guards/workspace.guard';
import { PrismaService } from '../../database/prisma.service';

/**
 * A member's saved chats on a paper (task-27). Each is its author's only:
 * every query names the author, and row-level security enforces it again.
 * Another member's chat, or one on another paper, is "not found".
 */
@Injectable()
export class PaperChatsService {
  constructor(private readonly prisma: PrismaService) {}

  list(scope: WorkspaceScope, paperId: string): Promise<PaperChatListResponse> {
    return this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      async (tx) => {
        const paper = await tx.workspacePaper.findFirst({
          where: { id: paperId },
          select: { id: true },
        });
        if (!paper) throw new NotFoundException('Paper not found.');
        const chats = await tx.paperChat.findMany({
          where: { workspacePaperId: paperId, userId: scope.userId },
          orderBy: { updatedAt: 'desc' },
          select: {
            id: true,
            title: true,
            updatedAt: true,
            _count: { select: { messages: true } },
          },
        });
        return chats.map((c) => ({
          id: c.id,
          title: c.title,
          updatedAt: c.updatedAt.toISOString(),
          messageCount: c._count.messages,
        }));
      },
    );
  }

  get(
    scope: WorkspaceScope,
    paperId: string,
    chatId: string,
  ): Promise<PaperChatResponse> {
    return this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      async (tx) => {
        const chat = await tx.paperChat.findFirst({
          where: {
            id: chatId,
            workspacePaperId: paperId,
            userId: scope.userId,
          },
          select: { id: true, title: true },
        });
        if (!chat) throw new NotFoundException('Chat not found.');
        const messages = await tx.chatMessage.findMany({
          where: { chatId },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        });
        return {
          id: chat.id,
          title: chat.title,
          messages: messages.map((m) => {
            const status = m.status === 'FAILED' ? 'FAILED' : 'READY';
            const createdAt = m.createdAt.toISOString();
            if (m.role === 'USER') {
              return {
                id: m.id,
                role: 'USER',
                text: m.text,
                status,
                createdAt,
              };
            }
            return {
              id: m.id,
              role: 'ASSISTANT',
              points: (m.points as SummaryPoint[] | null) ?? [], // written by AskService
              grounded: m.grounded ?? undefined,
              status,
              createdAt,
            };
          }),
        };
      },
    );
  }

  async remove(
    scope: WorkspaceScope,
    paperId: string,
    chatId: string,
  ): Promise<void> {
    const { count } = await this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      (tx) =>
        tx.paperChat.deleteMany({
          where: {
            id: chatId,
            workspacePaperId: paperId,
            userId: scope.userId,
          },
        }),
    );
    if (count === 0) throw new NotFoundException('Chat not found.');
  }
}
