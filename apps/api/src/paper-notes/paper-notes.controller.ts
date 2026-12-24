import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  paperNoteCreateRequestSchema,
  paperNoteListRequestSchema,
  paperNoteUpdateRequestSchema,
  type PaperNoteCreateRequest,
  type PaperNoteListRequest,
  type PaperNoteListResponse,
  type PaperNoteResponse,
  type PaperNoteUpdateRequest,
} from '@repo/contracts';
import { CurrentWorkspace, WorkspaceRole } from '../auth/decorators';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { ZodValidationPipe } from '../common/pipes';
import { PaperNotesService } from './paper-notes.service';

// Notes on a club's paper. WorkspaceGuard has checked the membership; who may
// see or change one note is decided in the service and in the RLS policies.
@Controller('workspaces/:workspaceId/papers/:paperId/notes')
export class PaperNotesController {
  constructor(private readonly notes: PaperNotesService) {}

  @Get()
  list(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Param('paperId', ParseUUIDPipe) paperId: string,
    @Query(new ZodValidationPipe(paperNoteListRequestSchema))
    query: PaperNoteListRequest,
  ): Promise<PaperNoteListResponse> {
    return this.notes.list(scope, paperId, query.cursor);
  }

  @Post()
  create(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Param('paperId', ParseUUIDPipe) paperId: string,
    @Body(new ZodValidationPipe(paperNoteCreateRequestSchema))
    body: PaperNoteCreateRequest,
  ): Promise<PaperNoteResponse> {
    return this.notes.create(scope, paperId, body);
  }

  @Patch(':noteId')
  edit(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Param('paperId', ParseUUIDPipe) paperId: string,
    @Param('noteId', ParseUUIDPipe) noteId: string,
    @Body(new ZodValidationPipe(paperNoteUpdateRequestSchema))
    body: PaperNoteUpdateRequest,
  ): Promise<PaperNoteResponse> {
    return this.notes.edit(scope, paperId, noteId, body.body);
  }

  @Delete(':noteId')
  @HttpCode(204)
  remove(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Param('paperId', ParseUUIDPipe) paperId: string,
    @Param('noteId', ParseUUIDPipe) noteId: string,
  ): Promise<void> {
    return this.notes.remove(scope, paperId, noteId);
  }

  @Put(':noteId/pin')
  @WorkspaceRole('MODERATOR')
  @HttpCode(204)
  pin(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Param('paperId', ParseUUIDPipe) paperId: string,
    @Param('noteId', ParseUUIDPipe) noteId: string,
  ): Promise<void> {
    return this.notes.pin(scope, paperId, noteId);
  }

  @Delete(':noteId/pin')
  @WorkspaceRole('MODERATOR')
  @HttpCode(204)
  unpin(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Param('paperId', ParseUUIDPipe) paperId: string,
    @Param('noteId', ParseUUIDPipe) noteId: string,
  ): Promise<void> {
    return this.notes.unpin(scope, paperId, noteId);
  }
}
