import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  clubCreateRequestSchema,
  clubRatingCreateRequestSchema,
  clubListRequestSchema,
  joinRequestCreateRequestSchema,
  type ClubCreateBody,
  type ClubDetailResponse,
  type ClubListResponse,
  type ClubRatingCreateRequest,
  type JoinRequestCreateRequest,
} from '@repo/contracts';
import { CurrentUser, RateLimit } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { ClubRatingsService } from './club-ratings.service';
import { ClubsService, type ClubListQuery } from './clubs.service';
import { JoinRequestsService } from './join-requests.service';

// The public club directory and club pages (task-6). Signed-in users only, as
// every route but /health, but no membership needed: they show the directory
// card, never what is private to members.
@Controller('clubs')
export class ClubsController {
  constructor(
    private readonly clubs: ClubsService,
    private readonly joinRequests: JoinRequestsService,
    private readonly ratings: ClubRatingsService,
  ) {}

  @Get()
  list(
    @CurrentUser('id') me: string,
    @Query(new ZodValidationPipe(clubListRequestSchema)) query: ClubListQuery,
  ): Promise<ClubListResponse> {
    return this.clubs.list(query, me);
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

  // Joins an open club, or asks to join one that approves its members. A
  // request emails every admin of the club, so it is limited per person
  @Post(':slug/join')
  @HttpCode(200)
  @RateLimit({ limit: 20, windowSeconds: 60 * 60 })
  async join(
    @CurrentUser('id') me: string,
    @Param('slug') slug: string,
    @Body(new ZodValidationPipe(joinRequestCreateRequestSchema))
    body: JoinRequestCreateRequest,
  ): Promise<ClubDetailResponse> {
    await this.joinRequests.join(slug, me, body);
    return this.clubs.detail(slug, me);
  }

  // Cancels the caller's waiting request
  @Delete(':slug/join')
  async cancelJoin(
    @CurrentUser('id') me: string,
    @Param('slug') slug: string,
  ): Promise<ClubDetailResponse> {
    await this.joinRequests.cancel(slug, me);
    return this.clubs.detail(slug, me);
  }

  // Creates or replaces the caller's rating of the club
  @Put(':slug/rating')
  async rate(
    @CurrentUser('id') me: string,
    @Param('slug') slug: string,
    @Body(new ZodValidationPipe(clubRatingCreateRequestSchema))
    body: ClubRatingCreateRequest,
  ): Promise<ClubDetailResponse> {
    await this.ratings.rate(slug, me, body);
    return this.clubs.detail(slug, me);
  }
}
