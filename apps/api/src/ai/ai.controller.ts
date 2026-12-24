import { Controller, Get } from '@nestjs/common';
import type { AiUsageResponse } from '@repo/contracts';
import { CurrentWorkspace } from '../auth/decorators';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { AiService } from './ai.service';

// WorkspaceGuard has already checked the membership (404 for anyone else)
@Controller('workspaces/:workspaceId/ai')
export class AiController {
  constructor(private readonly ai: AiService) {}

  /** The club's model calls this month against its quota: any member (task-28). */
  @Get('usage')
  usage(@CurrentWorkspace() scope: WorkspaceScope): Promise<AiUsageResponse> {
    return this.ai.usage(scope);
  }
}
