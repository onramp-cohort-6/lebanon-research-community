import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { AchievementsService } from './achievements.service';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import {
  achievementCreateRequestSchema,
  achievementUpdateRequestSchema,
  type AchievementCreateRequest,
  type AchievementListResponse,
  type AchievementResponse,
  type AchievementUpdateRequest,
} from '@repo/contracts';

// The achievement ledger, kept by its owner, who asks the named institution
// to verify an entry. PROJECT_CONTEXT.md 4.2; the moves are in achievement-status.ts.
@Controller('achievements')
export class AchievementsController {
  constructor(private readonly achievements: AchievementsService) {}

  @Get('mine')
  listMine(
    @CurrentUser('id') userId: string,
  ): Promise<AchievementListResponse> {
    return this.achievements.listMine(userId);
  }

  @Post()
  create(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(achievementCreateRequestSchema))
    body: AchievementCreateRequest,
  ): Promise<AchievementResponse> {
    return this.achievements.create(userId, body);
  }

  @Patch(':id')
  update(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(achievementUpdateRequestSchema))
    body: AchievementUpdateRequest,
  ): Promise<AchievementResponse> {
    return this.achievements.update(userId, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.achievements.remove(userId, id);
  }

  @Post(':id/request-verification')
  @HttpCode(200)
  requestVerification(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AchievementResponse> {
    return this.achievements.requestVerification(userId, id);
  }

  @Post(':id/withdraw')
  @HttpCode(200)
  withdraw(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AchievementResponse> {
    return this.achievements.withdraw(userId, id);
  }
}
