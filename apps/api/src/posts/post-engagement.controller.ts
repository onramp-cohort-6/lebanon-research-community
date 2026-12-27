import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  postCommentCreateRequestSchema,
  postPageRequestSchema,
  postReactionRequestSchema,
  type PostCommentCreateRequest,
  type PostCommentListResponse,
  type PostCommentResponse,
  type PostFeedResponse,
  type PostPageRequest,
  type PostReactionRequest,
  type PostReactionResponse,
} from '@repo/contracts';
import { CurrentUser, RateLimit } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { PostEngagementService } from './post-engagement.service';

// Comments, reactions and saves on a post (task-59, task-108). Like the feed,
// they are not under /workspaces/:workspaceId: the service checks who can read
// the post.
@Controller()
export class PostEngagementController {
  constructor(private readonly engagement: PostEngagementService) {}

  @Get('posts/:id/comments')
  comments(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodValidationPipe(postPageRequestSchema))
    { cursor }: PostPageRequest,
  ): Promise<PostCommentListResponse> {
    return this.engagement.comments(userId, id, cursor);
  }

  @Post('posts/:id/comments')
  @RateLimit({ limit: 60, windowSeconds: 60 * 60 })
  comment(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(postCommentCreateRequestSchema))
    body: PostCommentCreateRequest,
  ): Promise<PostCommentResponse> {
    return this.engagement.comment(userId, id, body);
  }

  @Delete('posts/:id/comments/:commentId')
  @HttpCode(204)
  removeComment(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('commentId', ParseUUIDPipe) commentId: string,
  ): Promise<void> {
    return this.engagement.removeComment(userId, id, commentId);
  }

  @Put('posts/:id/reaction')
  react(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(postReactionRequestSchema))
    { type }: PostReactionRequest,
  ): Promise<PostReactionResponse> {
    return this.engagement.react(userId, id, type);
  }

  @Delete('posts/:id/reaction')
  unreact(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PostReactionResponse> {
    return this.engagement.unreact(userId, id);
  }

  @Put('posts/:id/save')
  @HttpCode(204)
  save(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.engagement.save(userId, id);
  }

  @Delete('posts/:id/save')
  @HttpCode(204)
  unsave(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.engagement.unsave(userId, id);
  }

  @Get('me/saved-posts')
  saved(
    @CurrentUser('id') userId: string,
    @Query(new ZodValidationPipe(postPageRequestSchema))
    { cursor }: PostPageRequest,
  ): Promise<PostFeedResponse> {
    return this.engagement.saved(userId, cursor);
  }
}
