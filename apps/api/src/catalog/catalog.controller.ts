import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import {
  paperFeedRequestSchema,
  type PaperDetailResponse,
  type PaperFeedRequest,
  type PaperFeedResponse,
} from '@repo/contracts';
import type { User } from '@repo/db';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { CatalogService } from './catalog.service';

@Controller('papers')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  list(
    @CurrentUser() user: User,
    @Query(new ZodValidationPipe(paperFeedRequestSchema))
    query: PaperFeedRequest,
  ): Promise<PaperFeedResponse> {
    return this.catalog.list(user.id, query);
  }

  @Get(':id')
  detail(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PaperDetailResponse> {
    return this.catalog.detail(user.id, id);
  }
}
