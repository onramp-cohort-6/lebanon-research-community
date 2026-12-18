import { Controller, Get } from '@nestjs/common';
import type {
  MemberListResponse,
  WorkspaceSummaryResponse,
} from '@repo/contracts';
import { CurrentWorkspace } from '../auth/decorators';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { WorkspacesService } from './workspaces.service';

// Routes inside one workspace. WorkspaceGuard has already checked the
// membership: a non-member never reaches these handlers (404).
@Controller('workspaces/:workspaceId')
export class WorkspacesController {
  constructor(private readonly workspaces: WorkspacesService) {}

  @Get()
  summary(
    @CurrentWorkspace() scope: WorkspaceScope,
  ): Promise<WorkspaceSummaryResponse> {
    return this.workspaces.summary(scope);
  }

  @Get('members')
  members(
    @CurrentWorkspace() scope: WorkspaceScope,
  ): Promise<MemberListResponse> {
    return this.workspaces.members(scope);
  }
}
