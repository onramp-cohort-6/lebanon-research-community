import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  libraryKeywordSearchRequestSchema,
  paperAddRequestSchema,
  type LibraryKeywordSearchRequest,
  type LibraryKeywordSearchResponse,
  type PaperAddRequest,
  type PaperReaderResponse,
  type WorkspacePaperListResponse,
  type WorkspacePaperResponse,
} from '@repo/contracts';
import { CurrentWorkspace, RateLimit, WorkspaceRole } from '../auth/decorators';
import { AI_RATE_LIMIT } from '../auth/rate-limit.constants';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { ZodValidationPipe } from '../common/pipes';
import { KeywordSearchService } from './keyword-search.service';
import { PapersService } from './papers.service';

// A workspace's library. WorkspaceGuard has checked the membership: a
// non-member gets 404, and only a MODERATOR or ADMIN changes the library.
@Controller('workspaces/:workspaceId/papers')
export class PapersController {
  constructor(
    private readonly papers: PapersService,
    private readonly keywordSearch: KeywordSearchService,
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

  /** Search by keyword in this library: any member (task-24). */
  @Get('search')
  search(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Query(new ZodValidationPipe(libraryKeywordSearchRequestSchema))
    query: LibraryKeywordSearchRequest,
  ): Promise<LibraryKeywordSearchResponse> {
    return this.keywordSearch.search(scope, query.q);
  }

  @Get(':paperId/text')
  reader(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Param('paperId', ParseUUIDPipe) paperId: string,
  ): Promise<PaperReaderResponse> {
    return this.papers.reader(scope, paperId);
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
