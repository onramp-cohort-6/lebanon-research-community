import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import type { ResearcherProfileResponse } from '@repo/contracts';
import { CurrentUser } from '../auth/decorators';
import { ResearchersService } from './researchers.service';

// The researcher profile (task-11's minimal version; task-10 completes it)
@Controller('researchers')
export class ResearchersController {
  constructor(private readonly researchers: ResearchersService) {}

  @Get(':id')
  profile(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ResearcherProfileResponse> {
    return this.researchers.getProfile(userId, id.toLowerCase());
  }
}
