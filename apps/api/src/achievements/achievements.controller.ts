import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { AchievementsService } from './achievements.service';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import {
  achievementCreateRequestSchema,
  type AchievementCreateRequest,
  type AchievementListResponse,
  type AchievementResponse,
} from '@repo/contracts';

// The achievement ledger, kept by its owner. PROJECT_CONTEXT.md 4.2; the moves are in achievement-status.ts.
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

  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.achievements.remove(userId, id);
  }
}
