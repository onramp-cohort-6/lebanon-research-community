import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
} from '@nestjs/common';
import {
  joinRequestReviewRequestSchema,
  type JoinRequestReviewRequest,
  type MemberListResponse,
  WorkspaceListResponse,
  WorkspaceSummaryResponse,
} from '@repo/contracts';
import {
  CurrentUser,
  CurrentWorkspace,
  WorkspaceRole,
} from '../auth/decorators';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { ZodValidationPipe } from '../common/pipes';
import { JoinRequestsService } from './join-requests.service';
import { WorkspacesService } from './workspaces.service';

// The caller's workspaces, and routes inside one workspace. On a
// :workspaceId route WorkspaceGuard has already checked the membership: a
// non-member never reaches the handler (404).
@Controller('workspaces')
export class WorkspacesController {
  constructor(
    private readonly workspaces: WorkspacesService,
    private readonly joinRequests: JoinRequestsService,
  ) {}

  // Declared before ':workspaceId', which would otherwise match "mine"
  @Get('mine')
  mine(@CurrentUser('id') me: string): Promise<WorkspaceListResponse> {
    return this.workspaces.mine(me);
  }

  @Get(':workspaceId')
  summary(
    @CurrentWorkspace() scope: WorkspaceScope,
  ): Promise<WorkspaceSummaryResponse> {
    return this.workspaces.summary(scope);
  }

  @Get(':workspaceId/members')
  members(
    @CurrentWorkspace() scope: WorkspaceScope,
  ): Promise<MemberListResponse> {
    return this.workspaces.members(scope);
  }

  // An admin approves or rejects a waiting request; the list that comes back
  // no longer holds it
  @Patch(':workspaceId/join-requests/:requestId')
  @WorkspaceRole('ADMIN')
  async review(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @Body(new ZodValidationPipe(joinRequestReviewRequestSchema))
    body: JoinRequestReviewRequest,
  ): Promise<MemberListResponse> {
    await this.joinRequests.review(scope, requestId, body);
    return this.workspaces.members(scope);
  }
}
