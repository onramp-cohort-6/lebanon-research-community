import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import {
  institutionLeaderboardRequestSchema,
  institutionListRequestSchema,
  institutionRequestCreateRequestSchema,
  type InstitutionRequestCreateRequest,
  type InstitutionRequestResponse,
  type InstitutionLeaderboardRequest,
  type InstitutionLeaderboardResponse,
  type InstitutionListRequest,
  type InstitutionListResponse,
} from '@repo/contracts';
import { ZodValidationPipe } from '../common/pipes';
import { CurrentUser, RateLimit } from '../auth/decorators';
import { InstitutionRankingService } from '../ranking/institution-ranking.service';
import { OrganizationsService } from './organizations.service';

// The public side of organizations: every signed-in user can list and rank them,
// and ask for one that is missing.
// The /organizations routes are the platform admin's console.
@Controller('institutions')
export class InstitutionsController {
  constructor(
    private readonly organizationsService: OrganizationsService,
    private readonly institutionRanking: InstitutionRankingService,
  ) {}

  @Get()
  findActive(
    @Query(new ZodValidationPipe(institutionListRequestSchema))
    query: InstitutionListRequest,
  ): Promise<InstitutionListResponse> {
    return this.organizationsService.findActive(query.q);
  }

  @Post('requests')
  @RateLimit({ limit: 10, windowSeconds: 3600 })
  request(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(institutionRequestCreateRequestSchema))
    body: InstitutionRequestCreateRequest,
  ): Promise<InstitutionRequestResponse> {
    return this.organizationsService.request(userId, body);
  }

  @Get('leaderboard')
  leaderboard(
    @Query(new ZodValidationPipe(institutionLeaderboardRequestSchema))
    query: InstitutionLeaderboardRequest,
  ): Promise<InstitutionLeaderboardResponse> {
    return this.institutionRanking.leaderboard(query.limit);
  }
}
