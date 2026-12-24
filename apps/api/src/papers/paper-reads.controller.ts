import {
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Put,
} from '@nestjs/common';
import type { WorkspacePaperListResponse } from '@repo/contracts';
import { CurrentUser, CurrentWorkspace } from '../auth/decorators';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { PaperReadsService } from './paper-reads.service';

// "Continue reading" on the home page (task-18). Private to each member.
@Controller()
export class PaperReadsController {
  constructor(private readonly reads: PaperReadsService) {}

  @Get('me/reading')
  mine(@CurrentUser('id') me: string): Promise<WorkspacePaperListResponse> {
    return this.reads.mine(me);
  }

  // Its own call, not a side effect of GET .../text, which SWR repeats on its
  // own (a window focus) and which must stay safe to repeat
  @Put('workspaces/:workspaceId/papers/:paperId/read')
  @HttpCode(204)
  record(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Param('paperId', ParseUUIDPipe) paperId: string,
  ): Promise<void> {
    return this.reads.record(scope, paperId);
  }
}
