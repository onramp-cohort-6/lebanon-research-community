import { Module } from '@nestjs/common';
import { AchievementsModule } from '../achievements/achievements.module';
import { ResearchersController } from './researchers.controller';
import { ResearchersService } from './researchers.service';

@Module({
  imports: [AchievementsModule],
  controllers: [ResearchersController],
  providers: [ResearchersService],
  exports: [ResearchersService],
})
export class ResearchersModule {}
