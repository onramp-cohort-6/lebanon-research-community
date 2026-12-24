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
} from '@nestjs/common';
import {
  collectionCreateRequestSchema,
  collectionOrderRequestSchema,
  paperSaveRequestSchema,
  type CollectionCreateRequest,
  type CollectionDeleteResponse,
  type CollectionDetailResponse,
  type CollectionListResponse,
  type CollectionOrderRequest,
  type CollectionResponse,
  type PaperSaveRequest,
  type PaperSaveResponse,
} from '@repo/contracts';
import type { User } from '@repo/db';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { CollectionsService } from './collections.service';

@Controller()
export class CollectionsController {
  constructor(private readonly service: CollectionsService) {}

  @Get('me/collections')
  list(@CurrentUser() user: User): Promise<CollectionListResponse> {
    return this.service.list(user.id);
  }

  @Post('me/collections')
  create(
    @CurrentUser() user: User,
    @Body(new ZodValidationPipe(collectionCreateRequestSchema))
    body: CollectionCreateRequest,
  ): Promise<CollectionResponse> {
    return this.service.create(user.id, body);
  }

  @Get('me/collections/:id')
  detail(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CollectionDetailResponse> {
    return this.service.detail(user.id, id);
  }

  @Delete('me/collections/:id')
  remove(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CollectionDeleteResponse> {
    return this.service.remove(user.id, id);
  }

  @Delete('me/collections/:id/papers/:paperId')
  @HttpCode(204)
  removePaper(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('paperId', ParseUUIDPipe) paperId: string,
  ): Promise<void> {
    return this.service.removePaper(user.id, id, paperId);
  }

  @Put('me/collections/:id/order')
  reorder(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(collectionOrderRequestSchema))
    body: CollectionOrderRequest,
  ): Promise<CollectionDetailResponse> {
    return this.service.reorder(user.id, id, body.paperIds);
  }

  @Put('papers/:id/collections')
  save(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) paperId: string,
    @Body(new ZodValidationPipe(paperSaveRequestSchema))
    body: PaperSaveRequest,
  ): Promise<PaperSaveResponse> {
    return this.service.save(user.id, paperId, body.collectionIds);
  }
}
