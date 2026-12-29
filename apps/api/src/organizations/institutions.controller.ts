import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import {
  institutionLeaderboardRequestSchema,
  institutionRequestCreateRequestSchema,
  type InstitutionRequestCreateRequest,
  type InstitutionRequestResponse,
  type InstitutionLeaderboardRequest,
  type InstitutionLeaderboardResponse,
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
  findActive(): Promise<InstitutionListResponse> {
    return this.organizationsService.findActive();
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
