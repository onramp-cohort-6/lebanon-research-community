import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import {
  clubCreateRequestSchema,
  clubListRequestSchema,
  type ClubDetailResponse,
  type ClubListResponse,
} from '@repo/contracts';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import {
  ClubsService,
  type ClubCreateBody,
  type ClubListQuery,
} from './clubs.service';

// The public club directory and club pages (task-6). Signed-in users only, as
// every route but /health, but no membership needed: they show the directory
// card, never what is private to members.
@Controller('clubs')
export class ClubsController {
  constructor(private readonly clubs: ClubsService) {}

  @Get()
  list(
    @Query(new ZodValidationPipe(clubListRequestSchema)) query: ClubListQuery,
  ): Promise<ClubListResponse> {
    return this.clubs.list(query);
  }

  @Post()
  create(
    @CurrentUser('id') me: string,
    @Body(new ZodValidationPipe(clubCreateRequestSchema)) body: ClubCreateBody,
  ): Promise<ClubDetailResponse> {
    return this.clubs.create(me, body);
  }

  @Get(':slug')
  detail(
    @CurrentUser('id') me: string,
    @Param('slug') slug: string,
  ): Promise<ClubDetailResponse> {
    return this.clubs.detail(slug, me);
  }
}
