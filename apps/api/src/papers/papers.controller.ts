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
  Put,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  libraryKeywordSearchRequestSchema,
  type LibraryKeywordSearchRequest,
  type LibraryKeywordSearchResponse,
  aiModeSchema,
  askPaperRequestSchema,
  paperAddRequestSchema,
  paperRatingSetRequestSchema,
  type AiMode,
  type AskPaperRequest,
  type PaperChatListResponse,
  type PaperChatResponse,
  librarySearchRequestSchema,
  type LibrarySearchRequest,
  type LibrarySearchResponse,
  type PaperAddRequest,
  type PaperRatingResponse,
  type PaperRatingSetRequest,
  type PaperReaderResponse,
  type WorkspacePaperListResponse,
  type WorkspacePaperResponse,
} from '@repo/contracts';
import { CurrentWorkspace, RateLimit, WorkspaceRole } from '../auth/decorators';
import { AI_RATE_LIMIT } from '../auth/rate-limit.constants';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { ZodValidationPipe } from '../common/pipes';
import { KeywordSearchService } from './keyword-search.service';
import { AskService, type AskEvent } from './ask/ask.service';
import { PaperChatsService } from './ask/chats.service';
import { LibrarySearchService } from './library-search.service';
import { PaperRatingsService } from './paper-ratings.service';
import { PapersService } from './papers.service';
import { ReadingService } from './reading/reading.service';
import {
  writeEventStream,
  writeReadingStream,
  type SseFrame,
} from './reading/reading-stream';

// A workspace's library. WorkspaceGuard has checked the membership: a
// non-member gets 404. The club's setting says who adds a paper (task-117);
// only a MODERATOR or ADMIN removes one.
@Controller('workspaces/:workspaceId/papers')
export class PapersController {
  constructor(
    private readonly papers: PapersService,
    private readonly keywordSearch: KeywordSearchService,
    private readonly reading: ReadingService,
    private readonly ask: AskService,
    private readonly chats: PaperChatsService,
    private readonly librarySearch: LibrarySearchService,
    private readonly ratings: PaperRatingsService,
  ) {}

  @Get()
  list(
    @CurrentWorkspace() scope: WorkspaceScope,
  ): Promise<WorkspacePaperListResponse> {
    return this.papers.list(scope);
  }

  @Post()
  @RateLimit(AI_RATE_LIMIT) // each one is indexed, which calls the embedding model
  add(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Body(new ZodValidationPipe(paperAddRequestSchema)) body: PaperAddRequest,
  ): Promise<WorkspacePaperResponse> {
    return this.papers.add(scope, body);
  }

  /** Search by keyword in this library: any member (task-24). */
  @Get('search')
  searchByKeyword(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Query(new ZodValidationPipe(libraryKeywordSearchRequestSchema))
    query: LibraryKeywordSearchRequest,
  ): Promise<LibraryKeywordSearchResponse> {
    return this.keywordSearch.search(scope, query.q);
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

  /**
   * Ask this paper (task-27), answered as Server-Sent Events: `chat` first,
   * `point` per point, then `done` (or `error`). The paper, the chat and the
   * indexing checks run before the first byte, so their failures are JSON.
   */
  @Post(':paperId/ask')
  @RateLimit(AI_RATE_LIMIT) // every question calls the models
  async askPaper(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Param('paperId', ParseUUIDPipe) paperId: string,
    @Body(new ZodValidationPipe(askPaperRequestSchema)) body: AskPaperRequest,
    @Res() res: Response,
  ): Promise<void> {
    const events = await this.ask.ask(scope, paperId, body);
    await writeEventStream(res, events, toAskFrame);
  }

  /** The caller's own chats on this paper, newest first (task-27). */
  @Get(':paperId/chats')
  listChats(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Param('paperId', ParseUUIDPipe) paperId: string,
  ): Promise<PaperChatListResponse> {
    return this.chats.list(scope, paperId);
  }

  @Get(':paperId/chats/:chatId')
  getChat(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Param('paperId', ParseUUIDPipe) paperId: string,
    @Param('chatId', ParseUUIDPipe) chatId: string,
  ): Promise<PaperChatResponse> {
    return this.chats.get(scope, paperId, chatId);
  }

  @Delete(':paperId/chats/:chatId')
  @HttpCode(204)
  deleteChat(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Param('paperId', ParseUUIDPipe) paperId: string,
    @Param('chatId', ParseUUIDPipe) chatId: string,
  ): Promise<void> {
    return this.chats.remove(scope, paperId, chatId);
  }

  /** The club's average and the caller's own stars: any member (task-34). */
  @Get(':paperId/rating')
  rating(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Param('paperId', ParseUUIDPipe) paperId: string,
  ): Promise<PaperRatingResponse> {
    return this.ratings.get(scope, paperId);
  }

  @Put(':paperId/rating')
  setRating(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Param('paperId', ParseUUIDPipe) paperId: string,
    @Body(new ZodValidationPipe(paperRatingSetRequestSchema))
    body: PaperRatingSetRequest,
  ): Promise<PaperRatingResponse> {
    return this.ratings.set(scope, paperId, body.stars);
  }

  @Delete(':paperId/rating')
  @HttpCode(204)
  removeRating(
    @CurrentWorkspace() scope: WorkspaceScope,
    @Param('paperId', ParseUUIDPipe) paperId: string,
  ): Promise<void> {
    return this.ratings.remove(scope, paperId);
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

/** An ask event as the frame the web reads (contracts: ask-paper.response.ts). */
function toAskFrame(event: AskEvent): SseFrame {
  switch (event.type) {
    case 'chat':
      return {
        event: 'chat',
        data: { chatId: event.chatId, title: event.title },
      };
    case 'point':
      return { event: 'point', data: { point: event.point } };
    case 'done':
      return {
        event: 'done',
        data: {
          chatId: event.chatId,
          messageId: event.messageId,
          points: event.points,
          grounded: event.grounded,
          remainingQuestions: event.remainingQuestions,
        },
      };
    case 'error':
      return { event: 'error', data: { message: event.message } };
  }
}
