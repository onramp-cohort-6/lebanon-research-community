import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import {
  researcherListRequestSchema,
  type ResearcherListQuery,
  type ResearcherListResponse,
  type ResearcherProfileResponse,
} from '@repo/contracts';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { ResearchersService } from './researchers.service';

// The community directory and researcher profiles (task-10, task-11)
@Controller('researchers')
export class ResearchersController {
  constructor(private readonly researchers: ResearchersService) {}

  @Get()
  list(
    @Query(new ZodValidationPipe(researcherListRequestSchema))
    query: ResearcherListQuery,
  ): Promise<ResearcherListResponse> {
    return this.researchers.list(query);
  }

  @Get(':id')
  profile(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ResearcherProfileResponse> {
    return this.researchers.getProfile(userId, id.toLowerCase());
  }
}
