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
  postCreateRequestSchema,
  postFeedRequestSchema,
  type PostCreateRequest,
  type PostFeedRequest,
  type PostFeedResponse,
  type PostResponse,
} from '@repo/contracts';
import { CurrentUser, RateLimit } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { PostsService } from './posts.service';

// The feed (task-41, PROJECT_CONTEXT.md 4.7). It mixes public posts with those
// of the caller's clubs, so its routes are not under /workspaces/:workspaceId
// and the service checks membership itself.
@Controller('posts')
export class PostsController {
  constructor(private readonly posts: PostsService) {}

  @Get()
  feed(
    @CurrentUser('id') userId: string,
    @Query(new ZodValidationPipe(postFeedRequestSchema))
    query: PostFeedRequest,
  ): Promise<PostFeedResponse> {
    return this.posts.feed(userId, query);
  }

  @Get(':id')
  open(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PostResponse> {
    return this.posts.open(userId, id);
  }

  @Post()
  @RateLimit({ limit: 30, windowSeconds: 60 * 60 })
  create(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(postCreateRequestSchema))
    body: PostCreateRequest,
  ): Promise<PostResponse> {
    return this.posts.create(userId, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.posts.remove(userId, id);
  }
}
