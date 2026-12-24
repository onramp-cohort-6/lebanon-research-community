import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  clubUpdateRequestSchema,
  joinRequestReviewRequestSchema,
  memberRoleUpdateRequestSchema,
  type ClubDetailResponse,
  type ClubUpdateBody,
  type MemberRoleUpdateRequest,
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
import { ClubsService } from './clubs.service';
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
    private readonly clubs: ClubsService,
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

  // An admin edits the settings; only the ones sent change (task-49)
  @Patch(':workspaceId')
  @WorkspaceRole('ADMIN')
  update(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Body(new ZodValidationPipe(clubUpdateRequestSchema)) body: ClubUpdateBody,
  ): Promise<ClubDetailResponse> {
    return this.clubs.update(scope, body);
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

  // An admin changes a member's role; the list that comes back shows it
  @Patch(':workspaceId/members/:userId')
  @WorkspaceRole('ADMIN')
  async changeRole(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body(new ZodValidationPipe(memberRoleUpdateRequestSchema))
    body: MemberRoleUpdateRequest,
  ): Promise<MemberListResponse> {
    await this.workspaces.changeRole(scope, userId, body.role);
    return this.workspaces.members(scope);
  }

  // An admin puts a fresh approval back in the queue (a POST on its own
  // '/undo' path, so it never meets the PATCH above)
  @Post(':workspaceId/join-requests/:requestId/undo')
  @HttpCode(200)
  @WorkspaceRole('ADMIN')
  async undoApproval(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Param('requestId', ParseUUIDPipe) requestId: string,
  ): Promise<MemberListResponse> {
    await this.joinRequests.undoApproval(scope, requestId);
    return this.workspaces.members(scope);
  }
}
