import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  invitationCreateRequestSchema,
  invitationTokenRequestSchema,
  type InvitationCreateRequest,
  type InvitationListResponse,
  type InvitationPreviewResponse,
  type InvitationTokenRequest,
  type WorkspaceSummaryResponse,
} from '@repo/contracts';
import type { User } from '@repo/db';
import {
  CurrentUser,
  CurrentWorkspace,
  RateLimit,
  WorkspaceRole,
} from '../auth/decorators';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { ZodValidationPipe } from '../common/pipes';
import { InvitationsService } from './invitations.service';

// Invitations to a club or lab (task-14). Admins send, list and withdraw them;
// the person invited opens and accepts theirs with the token from the email.
@Controller()
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Get('workspaces/:workspaceId/invitations')
  @WorkspaceRole('ADMIN')
  list(
    @CurrentWorkspace() scope: WorkspaceScope,
  ): Promise<InvitationListResponse> {
    return this.invitations.list(scope);
  }

  // Each one emails an address the admin typed, so it has its own limit
  @Post('workspaces/:workspaceId/invitations')
  @WorkspaceRole('ADMIN')
  @RateLimit({ limit: 30, windowSeconds: 60 * 60 })
  async create(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Body(new ZodValidationPipe(invitationCreateRequestSchema))
    body: InvitationCreateRequest,
  ): Promise<InvitationListResponse> {
    await this.invitations.create(scope, body);
    return this.invitations.list(scope);
  }

  @Delete('workspaces/:workspaceId/invitations/:invitationId')
  @WorkspaceRole('ADMIN')
  async withdraw(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Param('invitationId', ParseUUIDPipe) invitationId: string,
  ): Promise<InvitationListResponse> {
    await this.invitations.withdraw(scope, invitationId);
    return this.invitations.list(scope);
  }

  // A POST so the token stays out of the URL; it changes nothing
  @Post('invitations/preview')
  @HttpCode(200)
  preview(
    @CurrentUser() me: User,
    @Body(new ZodValidationPipe(invitationTokenRequestSchema))
    body: InvitationTokenRequest,
  ): Promise<InvitationPreviewResponse> {
    return this.invitations.preview(me, body.token);
  }

  @Post('invitations/accept')
  @HttpCode(200)
  accept(
    @CurrentUser() me: User,
    @Body(new ZodValidationPipe(invitationTokenRequestSchema))
    body: InvitationTokenRequest,
  ): Promise<WorkspaceSummaryResponse> {
    return this.invitations.accept(me, body.token);
  }
}
