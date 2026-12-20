import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  clubSessionCreateRequestSchema,
  clubSessionUpdateRequestSchema,
  type ClubSessionCreateBody,
  type ClubSessionListResponse,
  type ClubSessionResponse,
  type ClubSessionUpdateBody,
} from '@repo/contracts';
import {
  CurrentUser,
  CurrentWorkspace,
  WorkspaceRole,
} from '../auth/decorators';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { ZodValidationPipe } from '../common/pipes';
import { ClubSessionsService } from './club-sessions.service';

// A club's meetings (task-32). Every member reads them; moderators and admins
// schedule and edit them.
@Controller()
export class ClubSessionsController {
  constructor(private readonly sessions: ClubSessionsService) {}

  @Get('me/sessions')
  mine(@CurrentUser('id') me: string): Promise<ClubSessionListResponse> {
    return this.sessions.mine(me);
  }

  @Get('workspaces/:workspaceId/sessions')
  list(
    @CurrentWorkspace() scope: WorkspaceScope,
  ): Promise<ClubSessionListResponse> {
    return this.sessions.list(scope);
  }

  @Post('workspaces/:workspaceId/sessions')
  @WorkspaceRole('MODERATOR')
  create(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Body(new ZodValidationPipe(clubSessionCreateRequestSchema))
    body: ClubSessionCreateBody,
  ): Promise<ClubSessionResponse> {
    return this.sessions.create(scope, body);
  }

  @Patch('workspaces/:workspaceId/sessions/:sessionId')
  @WorkspaceRole('MODERATOR')
  update(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body(new ZodValidationPipe(clubSessionUpdateRequestSchema))
    body: ClubSessionUpdateBody,
  ): Promise<ClubSessionResponse> {
    return this.sessions.update(scope, sessionId, body);
  }
}
