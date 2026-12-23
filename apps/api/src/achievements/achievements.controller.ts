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
  Query,
} from '@nestjs/common';
import { AchievementsService } from './achievements.service';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import {
  achievementCreateRequestSchema,
  achievementReviewRequestSchema,
  achievementUpdateRequestSchema,
  verificationQueueRequestSchema,
  type AchievementCreateRequest,
  type AchievementListResponse,
  type AchievementResponse,
  type AchievementReviewRequest,
  type AchievementUpdateRequest,
  type VerificationQueueRequest,
  type VerificationQueueResponse,
} from '@repo/contracts';

// The achievement ledger (the owner) and its verification (institution
// admins). PROJECT_CONTEXT.md 4.2; the moves are in achievement-status.ts.
@Controller('achievements')
export class AchievementsController {
  constructor(private readonly achievements: AchievementsService) {}

  @Get('mine')
  listMine(
    @CurrentUser('id') userId: string,
  ): Promise<AchievementListResponse> {
    return this.achievements.listMine(userId);
  }

  /** The newest verified achievements, for the home page (task-18). */
  @Get('recent')
  listRecent(): Promise<AchievementListResponse> {
    return this.achievements.listRecent();
  }

  @Get('verification-queue')
  queue(
    @CurrentUser('id') userId: string,
    @Query(new ZodValidationPipe(verificationQueueRequestSchema))
    query: VerificationQueueRequest,
  ): Promise<VerificationQueueResponse> {
    return this.achievements.queue(userId, query);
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

  @Patch(':id/review')
  review(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(achievementReviewRequestSchema))
    body: AchievementReviewRequest,
  ): Promise<AchievementResponse> {
    return this.achievements.review(userId, id, body);
  }
}
