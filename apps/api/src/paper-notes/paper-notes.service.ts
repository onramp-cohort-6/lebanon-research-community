import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type {
  NoteVisibility,
  PaperNoteCreateRequest,
  PaperNoteListResponse,
  PaperNoteResponse,
  PaperNoteThread,
} from '@repo/contracts';
import type { Prisma } from '@repo/db';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { decodeCursor, encodeCursor } from '../connections/connections.service';
import { PrismaService } from '../database/prisma.service';
import type { WorkspaceTx } from '../database/workspace-scope';

export const NOTES_PAGE_SIZE = 20;

const noteInclude = {
  user: { select: { id: true, name: true } },
} satisfies Prisma.PaperNoteInclude;
const threadInclude = {
  ...noteInclude,
  replies: {
    where: { deletedAt: null },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: noteInclude,
  },
} satisfies Prisma.PaperNoteInclude;

type NoteRow = Prisma.PaperNoteGetPayload<{ include: typeof noteInclude }>;
type ThreadRow = Prisma.PaperNoteGetPayload<{ include: typeof threadInclude }>;

function toNote(row: NoteRow): PaperNoteResponse {
  const isDeleted = row.deletedAt !== null;
  return {
    id: row.id,
    parentId: row.parentId,
    isDeleted,
    author: isDeleted
      ? null
      : { id: row.user.id, name: row.user.name || 'A member' },
    body: row.body,
    visibility: row.visibility as NoteVisibility, // paper_note_visibility_check
    paragraphId: row.paragraphId,
    isPinned: row.pinnedAt !== null,
    createdAt: row.createdAt.toISOString(),
    editedAt: row.editedAt?.toISOString() ?? null,
  };
}

const toThread = (row: ThreadRow): PaperNoteThread => ({
  ...toNote(row),
  replies: row.replies.map(toNote),
});

/**
 * Notes on a club's paper and its pinned critique (task-31, PROJECT_CONTEXT.md
 * 4.5). A private note exists for its author only: to anyone else, moderators
 * included, it is "not found". `visibleTo` says so in every query and
 * row-level security enforces it again.
 */
@Injectable()
export class PaperNotesService {
  private readonly logger = new Logger(PaperNotesService.name);

  constructor(private readonly prisma: PrismaService) {}

  list(
    scope: WorkspaceScope,
    paperId: string,
    cursorValue?: string,
  ): Promise<PaperNoteListResponse> {
    const cursor = decodeCursor(cursorValue);
    return this.inScope(scope, async (tx) => {
      await this.requirePaper(tx, paperId);
      const visible = this.visibleTo(scope, paperId);
      const pinned = await tx.paperNote.findFirst({
        where: { AND: [visible, { pinnedAt: { not: null } }] },
        include: threadInclude,
      });
      const rows = await tx.paperNote.findMany({
        where: {
          AND: [
            visible,
            { parentId: null, pinnedAt: null },
            // A deleted note stays only while it has replies
            {
              OR: [
                { deletedAt: null },
                { replies: { some: { deletedAt: null } } },
              ],
            },
            cursor
              ? {
                  OR: [
                    { createdAt: { lt: cursor.at } },
                    { createdAt: cursor.at, id: { lt: cursor.id } },
                  ],
                }
              : {},
          ],
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: NOTES_PAGE_SIZE + 1,
        include: threadInclude,
      });
      const page = rows.slice(0, NOTES_PAGE_SIZE);
      const last = page.at(-1);
      return {
        pinned: pinned && toThread(pinned),
        notes: page.map(toThread),
        nextCursor:
          rows.length > NOTES_PAGE_SIZE && last
            ? encodeCursor({ at: last.createdAt, id: last.id })
            : null,
      };
    });
  }

  async create(
    scope: WorkspaceScope,
    paperId: string,
    body: PaperNoteCreateRequest,
  ): Promise<PaperNoteResponse> {
    const row = await this.inScope(scope, async (tx) => {
      await this.requirePaper(tx, paperId);
      const place =
        'parentId' in body
          ? await this.replyPlace(tx, scope, paperId, body.parentId)
          : { visibility: body.visibility, paragraphId: body.paragraphId };
      return tx.paperNote.create({
        data: {
          workspaceId: scope.workspaceId,
          workspacePaperId: paperId,
          userId: scope.userId,
          body: body.body,
          ...place,
        },
        include: noteInclude,
      });
    });
    this.logger.log(
      `note ${row.id} (${row.visibility}) on paper ${paperId} by ${scope.userId}`,
    );
    return toNote(row);
  }

  /** The author only: nobody rewrites another member's words. */
  edit(
    scope: WorkspaceScope,
    paperId: string,
    noteId: string,
    body: string,
  ): Promise<PaperNoteResponse> {
    return this.inScope(scope, async (tx) => {
      const { count } = await tx.paperNote.updateMany({
        where: {
          id: noteId,
          workspacePaperId: paperId,
          userId: scope.userId,
          deletedAt: null,
        },
        data: { body, editedAt: new Date() },
      });
      const note = await this.requireNote(tx, scope, paperId, noteId);
      if (count === 0) {
        throw new ForbiddenException('Only its author can edit a note.');
      }
      return toNote(note);
    });
  }

  /**
   * The author, or a MODERATOR or ADMIN for a shared note. The words are
   * blanked and the row stays, so replies keep their place under a "note
   * deleted" line, also one being written at this moment.
   */
  async remove(
    scope: WorkspaceScope,
    paperId: string,
    noteId: string,
  ): Promise<void> {
    await this.inScope(scope, async (tx) => {
      const { count } = await tx.paperNote.updateMany({
        where: {
          id: noteId,
          workspacePaperId: paperId,
          deletedAt: null,
          OR: [
            { userId: scope.userId },
            ...(scope.role === 'MEMBER'
              ? []
              : [{ visibility: 'WORKSPACE' satisfies NoteVisibility }]),
          ],
        },
        data: {
          body: '',
          paragraphId: null,
          pinnedAt: null,
          deletedAt: new Date(),
        },
      });
      if (count > 0) return;
      await this.requireNote(tx, scope, paperId, noteId);
      throw new ForbiddenException(
        'Only its author or a moderator can delete a note.',
      );
    });
    this.logger.log(
      `note ${noteId} on paper ${paperId} deleted by ${scope.userId}`,
    );
  }

  /** Makes a shared top-level note the paper's one critique, in place of the current one. */
  async pin(
    scope: WorkspaceScope,
    paperId: string,
    noteId: string,
  ): Promise<void> {
    try {
      await this.inScope(scope, async (tx) => {
        const note = await this.requireNote(tx, scope, paperId, noteId);
        if (note.pinnedAt) return;
        if (note.parentId || note.visibility !== 'WORKSPACE') {
          throw new ConflictException(
            'Only a note shared with the club, not a reply, can be pinned.',
          );
        }
        await tx.paperNote.updateMany({
          where: { workspacePaperId: paperId, pinnedAt: { not: null } },
          data: { pinnedAt: null },
        });
        const { count } = await tx.paperNote.updateMany({
          where: { id: noteId, deletedAt: null },
          data: { pinnedAt: new Date() },
        });
        if (count === 0) throw new NotFoundException('Note not found.'); // deleted meanwhile
      });
    } catch (error) {
      // paper_note_one_pinned_key: another moderator pinned at the same moment
      if ((error as { code?: string }).code === 'P2002') {
        throw new ConflictException(
          'Another note was just pinned. Look again before replacing it.',
        );
      }
      throw error;
    }
    this.logger.log(
      `note ${noteId} pinned on paper ${paperId} by ${scope.userId}`,
    );
  }

  async unpin(
    scope: WorkspaceScope,
    paperId: string,
    noteId: string,
  ): Promise<void> {
    const { count } = await this.inScope(scope, (tx) =>
      tx.paperNote.updateMany({
        where: {
          id: noteId,
          workspacePaperId: paperId,
          pinnedAt: { not: null },
        },
        data: { pinnedAt: null },
      }),
    );
    if (count === 0) throw new NotFoundException('This note is not pinned.');
    this.logger.log(
      `note ${noteId} unpinned on paper ${paperId} by ${scope.userId}`,
    );
  }

  private inScope<T>(
    scope: WorkspaceScope,
    work: (tx: WorkspaceTx) => Promise<T>,
  ): Promise<T> {
    return this.prisma.forWorkspace(scope.workspaceId, scope.userId, work);
  }

  private visibleTo(
    scope: WorkspaceScope,
    paperId: string,
  ): Prisma.PaperNoteWhereInput {
    return {
      workspacePaperId: paperId,
      OR: [{ visibility: 'WORKSPACE' }, { userId: scope.userId }],
    };
  }

  private async requirePaper(tx: WorkspaceTx, paperId: string): Promise<void> {
    const paper = await tx.workspacePaper.findFirst({
      where: { id: paperId },
      select: { id: true },
    });
    if (!paper) throw new NotFoundException('Paper not found.');
  }

  /** A note the caller can see and that is not deleted, or 404. */
  private async requireNote(
    tx: WorkspaceTx,
    scope: WorkspaceScope,
    paperId: string,
    noteId: string,
  ): Promise<NoteRow> {
    const note = await tx.paperNote.findFirst({
      where: {
        AND: [this.visibleTo(scope, paperId), { id: noteId, deletedAt: null }],
      },
      include: noteInclude,
    });
    if (!note) throw new NotFoundException('Note not found.');
    return note;
  }

  private async replyPlace(
    tx: WorkspaceTx,
    scope: WorkspaceScope,
    paperId: string,
    parentId: string,
  ) {
    const parent = await this.requireNote(tx, scope, paperId, parentId);
    if (parent.parentId) {
      throw new BadRequestException('Reply to the note, not to a reply.');
    }
    return { parentId, visibility: parent.visibility };
  }
}
