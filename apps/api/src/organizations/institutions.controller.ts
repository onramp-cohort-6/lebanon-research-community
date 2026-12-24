import { Controller, Get, Query } from '@nestjs/common';
import {
  institutionLeaderboardRequestSchema,
  type InstitutionLeaderboardRequest,
  type InstitutionLeaderboardResponse,
  type InstitutionListResponse,
} from '@repo/contracts';
import { ZodValidationPipe } from '../common/pipes';
import { InstitutionRankingService } from '../ranking/institution-ranking.service';
import { OrganizationsService } from './organizations.service';

// The public side of organizations: every signed-in user can list and rank them.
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

  @Get('leaderboard')
  leaderboard(
    @Query(new ZodValidationPipe(institutionLeaderboardRequestSchema))
    query: InstitutionLeaderboardRequest,
  ): Promise<InstitutionLeaderboardResponse> {
    return this.institutionRanking.leaderboard(query.limit);
  }
}
