import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  paperReviewDecideRequestSchema,
  paperReviewListRequestSchema,
  type PaperReviewDecideRequest,
  type PaperReviewListRequest,
  type PaperReviewListResponse,
} from '@repo/contracts';
import { CurrentUser, PlatformAdmin, RateLimit } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { PaperReviewsService } from './paper-reviews.service';

// Papers a person must decide on (task-114), for platform admins only
@PlatformAdmin()
@Controller('paper-reviews')
export class PaperReviewsController {
  constructor(private readonly reviews: PaperReviewsService) {}

  @Get()
  list(
    @CurrentUser('id') adminId: string,
    @Query(new ZodValidationPipe(paperReviewListRequestSchema))
    query: PaperReviewListRequest,
  ): Promise<PaperReviewListResponse> {
    return this.reviews.list(adminId, query);
  }

  @Post(':id/decision')
  @RateLimit({ limit: 300, windowSeconds: 3600 }) // each one can send mail
  @HttpCode(204)
  decide(
    @CurrentUser('id') adminId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(paperReviewDecideRequestSchema))
    body: PaperReviewDecideRequest,
  ): Promise<void> {
    return this.reviews.decide(adminId, id, body);
  }
}
