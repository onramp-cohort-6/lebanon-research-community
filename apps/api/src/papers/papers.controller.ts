import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  aiModeSchema,
  paperAddRequestSchema,
  type AiMode,
  librarySearchRequestSchema,
  type LibrarySearchRequest,
  type LibrarySearchResponse,
  type PaperAddRequest,
  type PaperReaderResponse,
  type WorkspacePaperListResponse,
  type WorkspacePaperResponse,
} from '@repo/contracts';
import { CurrentWorkspace, RateLimit, WorkspaceRole } from '../auth/decorators';
import { AI_RATE_LIMIT } from '../auth/rate-limit.constants';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { ZodValidationPipe } from '../common/pipes';
import { LibrarySearchService } from './library-search.service';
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
    private readonly librarySearch: LibrarySearchService,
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

  /** Search by meaning in this library: any member (task-21). */
  @Post('semantic-search')
  @HttpCode(200)
  @RateLimit(AI_RATE_LIMIT) // each search embeds the question
  search(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Body(new ZodValidationPipe(librarySearchRequestSchema))
    body: LibrarySearchRequest,
  ): Promise<LibrarySearchResponse> {
    return this.librarySearch.search(scope, body.query);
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
   * member may open it: a first open generates it for the club, and a member
   * who opens it meanwhile waits inside the stream. Only a request
   * that asks for `text/event-stream` (the reader's EventSource) may start a
   * model call; any other only reads the cache (ReadingService.read).
   */
  @Get(':paperId/ai/:mode')
  @RateLimit(AI_RATE_LIMIT) // a first open calls the model
  async readingMode(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Param('paperId', ParseUUIDPipe) paperId: string,
    @Param('mode', new ZodValidationPipe(aiModeSchema)) mode: AiMode,
    @Headers('accept') accept: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    // Only the paper and indexing checks run before a header is written (404,
    // 409). The monthly quota is checked with the model call, and a wait can
    // run out, so those refusals are SSE `error` events, not JSON statuses.
    // When the browser leaves, a waiting member stops polling; a running
    // generation does not stop.
    const aborted = new AbortController();
    res.on('close', () => aborted.abort());
    const outcome = await this.reading.read(
      scope,
      paperId,
      mode,
      { generate: accept?.includes('text/event-stream') ?? false },
      aborted.signal,
    );
    await writeReadingStream(res, outcome);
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
