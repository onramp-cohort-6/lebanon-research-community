import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  aiModeSchema,
  paperAddRequestSchema,
  type AiMode,
  type PaperAddRequest,
  type PaperReaderResponse,
  type WorkspacePaperListResponse,
  type WorkspacePaperResponse,
} from '@repo/contracts';
import { CurrentWorkspace, RateLimit, WorkspaceRole } from '../auth/decorators';
import { AI_RATE_LIMIT } from '../auth/rate-limit.constants';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { ZodValidationPipe } from '../common/pipes';
import { PapersService } from './papers.service';
import { ReadingService } from './reading/reading.service';
import { writeReadingStream } from './reading/reading-stream';

// A workspace's library. WorkspaceGuard has checked the membership: a
// non-member gets 404, and only a MODERATOR or ADMIN changes the library.
@Controller('workspaces/:workspaceId/papers')
export class PapersController {
  constructor(
    private readonly papers: PapersService,
    private readonly reading: ReadingService,
  ) {}

  @Get()
  list(
    @CurrentWorkspace() scope: WorkspaceScope,
  ): Promise<WorkspacePaperListResponse> {
    return this.papers.list(scope);
  }

  @Post()
  @WorkspaceRole('MODERATOR')
  add(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Body(new ZodValidationPipe(paperAddRequestSchema)) body: PaperAddRequest,
  ): Promise<WorkspacePaperResponse> {
    return this.papers.add(scope, body);
  }

  @Get(':paperId/text')
  reader(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Param('paperId', ParseUUIDPipe) paperId: string,
  ): Promise<PaperReaderResponse> {
    return this.papers.reader(scope, paperId);
  }

  /**
   * One of the four reading modes (task-22), streamed as Server-Sent Events:
   * `point` per point, then `done`; a cached answer is a single `done`. Any
   * member may open it: a first open generates it for the club.
   */
  @Get(':paperId/ai/:mode')
  @RateLimit(AI_RATE_LIMIT) // a first open calls the model
  async readingMode(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Param('paperId', ParseUUIDPipe) paperId: string,
    @Param('mode', new ZodValidationPipe(aiModeSchema)) mode: AiMode,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    // Every check (paper, indexing, quota claim) runs before a header is written
    const outcome = await this.reading.read(scope, paperId, mode);
    await writeReadingStream(req, res, outcome);
  }

  /** Retry for a paper whose indexing failed: any member (task-20). */
  @Post(':paperId/reindex')
  @HttpCode(202)
  @RateLimit(AI_RATE_LIMIT) // the job calls the embedding model
  reindex(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Param('paperId', ParseUUIDPipe) paperId: string,
  ): Promise<WorkspacePaperResponse> {
    return this.papers.reindex(scope, paperId);
  }

  @Delete(':paperId')
  @HttpCode(204)
  @WorkspaceRole('MODERATOR')
  remove(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Param('paperId', ParseUUIDPipe) paperId: string,
  ): Promise<void> {
    return this.papers.remove(scope, paperId);
  }
}
