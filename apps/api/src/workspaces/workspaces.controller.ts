import { Controller, Get } from '@nestjs/common';
import type {
  MemberListResponse,
  WorkspaceListResponse,
  WorkspaceSummaryResponse,
} from '@repo/contracts';
import { CurrentUser, CurrentWorkspace } from '../auth/decorators';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { WorkspacesService } from './workspaces.service';

// The caller's workspaces, and routes inside one workspace. On a
// :workspaceId route WorkspaceGuard has already checked the membership: a
// non-member never reaches the handler (404).
@Controller('workspaces')
export class WorkspacesController {
  constructor(private readonly workspaces: WorkspacesService) {}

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
}
